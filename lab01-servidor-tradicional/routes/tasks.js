const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Task = require('../models/Task');
const database = require('../database/database');
const { authMiddleware } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { cacheMiddleware, clearUserCache } = require('../middleware/cache');
const { logger } = require('../middleware/logger');
const { userRateLimit } = require('../middleware/userRateLimit');

const router = express.Router();

// Todas as rotas requerem autenticação
router.use(authMiddleware);
router.use(userRateLimit(100, 60));
// Listar tarefas
router.get('/', cacheMiddleware(30), async (req, res) => {
  try {
    const { completed, priority } = req.query;
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    let sql      = 'SELECT * FROM tasks WHERE userId = ?';
    let countSql = 'SELECT COUNT(*) as total FROM tasks WHERE userId = ?';
    const params = [req.user.id];

    if (completed !== undefined) {
      sql      += ' AND completed = ?';
      countSql += ' AND completed = ?';
      params.push(completed === 'true' ? 1 : 0);
    }

    if (priority) {
      sql      += ' AND priority = ?';
      countSql += ' AND priority = ?';
      params.push(priority);
    }

    sql += ' ORDER BY createdAt DESC LIMIT ? OFFSET ?';

    const [rows, countRow] = await Promise.all([
      database.all(sql, [...params, limit, offset]),
      database.get(countSql, params)
    ]);

    const total      = countRow.total;
    const totalPages = Math.ceil(total / limit);
    const tasks      = rows.map(row => new Task({ ...row, completed: row.completed === 1 }));

    res.json({
      success: true,
      data: {
        tasks: tasks.map(task => task.toJSON()),
        pagination: {
          total,
          page,
          limit,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Erro ao listar tarefas', { error: error.message, userId: req.user?.id });
    res.status(500).json({ success: false, message: 'Erro interno do servidor' });
  }
});

// Criar tarefa
router.post('/', userRateLimit(10, 60), validate('task'), async (req, res) => {
    try {
        const taskData = { 
            id: uuidv4(), 
            ...req.body, 
            userId: req.user.id 
        };
        
        const task = new Task(taskData);
        const validation = task.validate();
        
        if (!validation.isValid) {
            return res.status(400).json({
                success: false,
                message: 'Dados inválidos',
                errors: validation.errors
            });
        }

        await database.run(
            'INSERT INTO tasks (id, title, description, priority, userId) VALUES (?, ?, ?, ?, ?)',
            [task.id, task.title, task.description, task.priority, task.userId]
        );
        clearUserCache(req.user.id);
        res.status(201).json({
            success: true,
            message: 'Tarefa criada com sucesso',
            data: task.toJSON()
        });
    } catch (error) {
        logger.error('Erro ao criar tarefa', { error: error.message, userId: req.user?.id });
        res.status(500).json({ success: false, message: 'Erro interno do servidor' });
    }
});

// Buscar tarefa por ID
router.get('/:id', async (req, res) => {
    try {
        const row = await database.get(
            'SELECT * FROM tasks WHERE id = ? AND userId = ?',
            [req.params.id, req.user.id]
        );

        if (!row) {
            return res.status(404).json({
                success: false,
                message: 'Tarefa não encontrada'
            });
        }

        const task = new Task({...row, completed: row.completed === 1});
        res.json({
            success: true,
            data: task.toJSON()
        });
    } catch (error) {
        logger.error('Erro ao buscar tarefa', { error: error.message, userId: req.user?.id });
        res.status(500).json({ success: false, message: 'Erro interno do servidor' });
    }
});

// Atualizar tarefa
router.put('/:id', async (req, res) => {
    try {
        const { title, description, completed, priority } = req.body;
        
        const result = await database.run(
            'UPDATE tasks SET title = ?, description = ?, completed = ?, priority = ? WHERE id = ? AND userId = ?',
            [title, description, completed ? 1 : 0, priority, req.params.id, req.user.id]
        );

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Tarefa não encontrada'
            });
        }

        const updatedRow = await database.get(
            'SELECT * FROM tasks WHERE id = ? AND userId = ?',
            [req.params.id, req.user.id]
        );

        const task = new Task({...updatedRow, completed: updatedRow.completed === 1});
        clearUserCache(req.user.id);
        res.json({
            success: true,
            message: 'Tarefa atualizada com sucesso',
            data: task.toJSON()
        });
    } catch (error) {
        logger.error('Erro ao atualizar tarefa', { error: error.message, userId: req.user?.id });
        res.status(500).json({ success: false, message: 'Erro interno do servidor' });
    }
});

// Deletar tarefa
router.delete('/:id', async (req, res) => {
    try {
        const result = await database.run(
            'DELETE FROM tasks WHERE id = ? AND userId = ?',
            [req.params.id, req.user.id]
        );

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Tarefa não encontrada'
            });
        }
        clearUserCache(req.user.id);
        res.json({
            success: true,
            message: 'Tarefa deletada com sucesso'
        });
    } catch (error) {
        logger.error('Erro ao deletar tarefa', { error: error.message, userId: req.user?.id });
        res.status(500).json({ success: false, message: 'Erro interno do servidor' });
    }
});

// Estatísticas
// Listar tarefas com filtros avançados
router.get('/', cacheMiddleware(30), async (req, res) => {
  try {
    const { completed, priority, search, dateFrom, dateTo, orderBy, order } = req.query;
    const page   = parseInt(req.query.page)  || 1;
    const limit  = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    let sql      = 'SELECT * FROM tasks WHERE userId = ?';
    let countSql = 'SELECT COUNT(*) as total FROM tasks WHERE userId = ?';
    const params = [req.user.id];

    // Filtro por completed
    if (completed !== undefined) {
      sql      += ' AND completed = ?';
      countSql += ' AND completed = ?';
      params.push(completed === 'true' ? 1 : 0);
    }

    // Filtro por priority
    if (priority) {
      sql      += ' AND priority = ?';
      countSql += ' AND priority = ?';
      params.push(priority);
    }

    // Filtro por texto (título ou descrição)
    if (search) {
      sql      += ' AND (title LIKE ? OR description LIKE ?)';
      countSql += ' AND (title LIKE ? OR description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    // Filtro por data de criação
    if (dateFrom) {
      sql      += ' AND createdAt >= ?';
      countSql += ' AND createdAt >= ?';
      params.push(dateFrom);
    }

    if (dateTo) {
      sql      += ' AND createdAt <= ?';
      countSql += ' AND createdAt <= ?';
      params.push(dateTo);
    }

    // Ordenação dinâmica
    const allowedOrderBy = ['createdAt', 'title', 'priority'];
    const allowedOrder   = ['ASC', 'DESC'];
    const safeOrderBy    = allowedOrderBy.includes(orderBy) ? orderBy : 'createdAt';
    const safeOrder      = allowedOrder.includes(order?.toUpperCase()) ? order.toUpperCase() : 'DESC';

    sql += ` ORDER BY ${safeOrderBy} ${safeOrder} LIMIT ? OFFSET ?`;

    const [rows, countRow] = await Promise.all([
      database.all(sql, [...params, limit, offset]),
      database.get(countSql, params)
    ]);

    const total      = countRow.total;
    const totalPages = Math.ceil(total / limit);
    const tasks      = rows.map(row => new Task({ ...row, completed: row.completed === 1 }));

    res.json({
      success: true,
      data: {
        tasks: tasks.map(task => task.toJSON()),
        pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 }
      }
    });
  } catch (error) {
    logger.error('Erro ao listar tarefas', { error: error.message, userId: req.user?.id });
    res.status(500).json({ success: false, message: 'Erro interno do servidor' });
  }
});

module.exports = router;