# TODO API — TypeScript (TDD)

Roteiro rápido para rodar o projeto:

1. `npm install`
2. `npm test` — roda os testes (unit + integração)
3. `npm run dev` — roda em dev com reload (porta 3000)

Endpoints:
- `POST /todos` — cria todo: `{ title, date (YYYY-MM-DD), deps: string[] }`
- `GET /todos` — lista
- `GET /todos/:id` — obtém
- `PATCH /todos/:id` — atualiza (aceita `date`, `title`, `deps`)
- `DELETE /todos/:id` — deleta (retorna 409 se houver dependentes)

Principais decisões:
- In-memory repository para testes/implementação inicial
- Ao alterar a `date` de um item, propagamos as mudanças para *dependentes* mantendo o deslocamento relativo (ex.: se B estava 1 dia após A, continua 1 dia após a nova data de A)
- Exclusão é bloqueada por padrão quando existem dependentes (HTTP 409). Há possibilidade de implementar `cascade=true` se desejar.