export type ID = string;

export interface Todo {
    id: ID;
    title: string;
    date: string; // YYYY-MM-DD
    deps: ID[]; // this item depends on these IDs (prerequisites)
}

export interface CreateTodoPayload {
    title: string;
    date: string;
    deps?: ID[];
}

export interface UpdateTodoPayload {
    title?: string;
    date?: string;
    deps?: ID[];
}