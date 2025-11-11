import { Todo, CreateTodoPayload, UpdateTodoPayload } from './todo';
import { InMemoryRepo } from '../infra/inMemoryRepo';
import { v4 as uuidv4 } from 'uuid';
import { parseISO, differenceInCalendarDays, addDays, format } from 'date-fns';

export class TodoService {
    constructor(private repo: InMemoryRepo) {}

    async create(payload: CreateTodoPayload): Promise<Todo> {
        const deps = payload.deps ?? [];
        // validate deps exist
        for (const d of deps) {
            if (!(await this.repo.exists(d))) throw new Error(`Dependency not found: ${d}`);
        }
        const id = uuidv4();
        const item: Todo = { id, title: payload.title, date: payload.date, deps };
        // cycle check: adding item with deps pointing to existing nodes cannot create a cycle because new item has no incoming edges yet
        await this.repo.create(item);
        return item;
    }

    async get(id: string): Promise<Todo> {
        const it = await this.repo.get(id);
        if (!it) throw new Error('NotFound');
        return it;
    }

    async list(): Promise<Todo[]> {
        return this.repo.list();
    }

    async addDependency(itemId: string, depId: string): Promise<void> {
        const item = await this.repo.get(itemId);
        const dep = await this.repo.get(depId);
        if (!item || !dep) throw new Error('NotFound');
        // check cycle: dep -> ... -> item should not exist
        if (await this.pathExists(depId, itemId)) throw new Error('Cycle detected');
        if (!item.deps.includes(depId)) {
            item.deps.push(depId);
            await this.repo.save(item);
        }
    }

    // check if path from fromId to toId exists via deps graph following dependencies edges (from -> dep)
    private async pathExists(fromId: string, toId: string): Promise<boolean> {
        const visited = new Set<string>();
        const stack: string[] = [fromId];
        while (stack.length) {
            const cur = stack.pop()!;
            if (cur === toId) return true;
            if (visited.has(cur)) continue;
            visited.add(cur);
            const node = await this.repo.get(cur);
            if (!node) continue;
            // follow its deps (edges from node to its deps)
            for (const d of node.deps) stack.push(d);
        }
        return false;
    }


    async update(id: string, patch: UpdateTodoPayload): Promise<Todo> {
        const item = await this.repo.get(id);
        if (!item) throw new Error('NotFound');
        const oldDate = item.date;
        if (patch.title !== undefined) item.title = patch.title;
        if (patch.deps !== undefined) {
            // validate deps exists and not create cycle
            for (const d of patch.deps) {
                if (!(await this.repo.exists(d))) throw new Error(`Dependency not found: ${d}`);
            }
            // quick cycle check: ensure that for every dep d, there is no path from d to item (would create cycle)
            for (const d of patch.deps) {
                if (await this.pathExists(d, id)) throw new Error('Cycle detected');
            }
            item.deps = patch.deps;
        }
        if (patch.date !== undefined) {
            const newDate = patch.date;
            // set new date and persist
            item.date = newDate;
            await this.repo.save(item);
            // propagate to dependents
            await this.propagateDateChangeFrom(item.id, oldDate, newDate);
        } else {
            await this.repo.save(item);
        }
        return item;
    }

    private async propagateDateChangeFrom(rootId: string, oldRootDateIso: string, newRootDateIso: string) {
        const queue: string[] = [rootId];
        const visited = new Set<string>();
        const dependentsToProcess: string[] = [];

        while (queue.length) {
            const cur = queue.shift()!;
            const deps = await this.repo.getDependents(cur);
            for (const d of deps) {
                if (!visited.has(d.id)) {
                    visited.add(d.id);
                    dependentsToProcess.push(d.id);
                    queue.push(d.id);
                }
            }
        }

        // map old dates
        const oldDates: Map<string, string> = new Map();
        for (const id of dependentsToProcess) {
            const it = await this.repo.get(id);
            if (it) oldDates.set(id, it.date);
        }

        // now process level-order starting from root's direct dependents
        const processQueue: Array<{ parentId: string; parentOldDate: string; parentNewDate: string }> = [];
        processQueue.push({ parentId: rootId, parentOldDate: oldRootDateIso, parentNewDate: newRootDateIso });

        while (processQueue.length) {
            const { parentId, parentOldDate, parentNewDate } = processQueue.shift()!;
            const deps = await this.repo.getDependents(parentId);
            for (const d of deps) {
                const depOldDate = oldDates.get(d.id) ?? d.date;
                const offset = differenceInCalendarDays(parseISO(depOldDate), parseISO(parentOldDate));
                const depNewDate = format(addDays(parseISO(parentNewDate), offset), 'yyyy-MM-dd');
                // capture this dependent's old date before overwriting for its children
                const depOldForChildren = depOldDate;
                d.date = depNewDate;
                await this.repo.save(d);
                processQueue.push({ parentId: d.id, parentOldDate: depOldForChildren, parentNewDate: depNewDate });
            }
        }
    }


    async delete(id: string): Promise<void> {
        const dependents = await this.repo.getDependents(id);
        if (dependents.length > 0) {
            throw new Error('HasDependents');
        }
        await this.repo.delete(id);
    }
}