Autenticação
POST /api/auth/register — Cadastrar usuário

// Body
{ "email": "user@test.com", "username": "testuser", "password": "123456", "firstName": "João", "lastName": "Silva" }

// Resposta 201
{ "success": true, "message": "Usuário criado com sucesso", "data": { "id": "...", "email": "user@test.com" } }

POST /api/auth/login — Fazer login

// Body
{ "identifier": "user@test.com", "password": "123456" }

// Resposta 200
{ "success": true, "data": { "token": "eyJ...", "user": { "id": "...", "email": "user@test.com" } } }

GET /api/tasks — Listar tarefas

// Query params opcionais:
?page=1&limit=10&priority=high&completed=false&search=texto&dateFrom=2026-01-01&dateTo=2026-12-31&orderBy=createdAt&order=DESC

// Resposta 200
{ "success": true, "data": { "tasks": [...], "pagination": { "total": 10, "page": 1, "totalPages": 2, "hasNext": true, "hasPrev": false } } }

POST /api/tasks — Criar tarefa

// Body
{ "title": "Minha Tarefa", "description": "Descrição", "priority": "high" }

// Resposta 201
{ "success": true, "message": "Tarefa criada com sucesso", "data": { "id": "...", "title": "Minha Tarefa" } }

DELETE /api/tasks/:id — Deletar tarefa

// Resposta 200
{ "success": true, "message": "Tarefa deletada com sucesso" }

GET /api/tasks/stats/summary — Estatísticas

// Resposta 200
{ "success": true, "data": { "total": 10, "completed": 6, "pending": 4, "completionRate": "60.00" } }

## Limitações Arquiteturais

### 1. Escalabilidade Vertical
O servidor roda em um único processo Node.js. Isso significa que toda a carga
da aplicação depende de uma única máquina, se o tráfego crescer, a única
solução é aumentar o hardware do servidor. Não é possível distribuir a carga
entre múltiplas máquinas de forma simples.

### 2. Single Point of Failure
Se o servidor cair, toda a aplicação para. Não existe redundância nem
mecanismo automático de recuperação. Em produção isso seria um problema
crítico de disponibilidade.

### 3. Cache em Memória
O cache implementado vive dentro do processo Node.js. Se o servidor reiniciar,
todo o cache é perdido. Além disso, se houvesse múltiplas instâncias do
servidor rodando, cada uma teria seu próprio cache isolado, causando
inconsistências nos dados.

### 4. Banco de Dados SQLite
O SQLite é um banco de dados baseado em arquivo, ótimo para desenvolvimento
mas inadequado para produção com múltiplos usuários simultâneos. Ele não
suporta bem escritas concorrentes e não pode ser compartilhado entre
múltiplos servidores.

### 5. Rate Limiting em Memória
Assim como o cache, o rate limiting é armazenado em memória. Se o servidor
reiniciar, os contadores são zerados. Com múltiplas instâncias, cada servidor
teria seu próprio contador, tornando o limite ineficaz.

### 6. Processamento Síncrono
Operações pesadas bloqueiam o event loop do Node.js. Como todas as
requisições passam pelo mesmo processo, uma operação lenta afeta todos
os outros usuários simultaneamente.

### Como resolver em uma arquitetura mais robusta?
- Substituir SQLite por PostgreSQL ou MySQL
- Usar Redis para cache e rate limiting compartilhados
- Adotar um load balancer com múltiplas instâncias
- Implementar filas de processamento para tarefas pesadas
- Adicionar um serviço de monitoramento e reinicialização automática