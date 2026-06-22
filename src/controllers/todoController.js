const { validationResult } = require('express-validator');
const { Op } = require('sequelize');
const Todo = require('../models/Todo');

// ─── POST /todos ───────────────────────────────────────────────────────────────
const createTodo = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }

    const { title, completed = false } = req.body;
    const userId = req.user.id;

    const todo = await Todo.create({ title, completed, userId });

    return res.status(201).json({
      message: 'Todo created successfully.',
      todo,
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /todos ────────────────────────────────────────────────────────────────
const getTodos = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const where = { userId };

    // Filter by completion status
    if (req.query.completed !== undefined) {
      where.completed = req.query.completed === 'true';
    }

    const { count, rows: todos } = await Todo.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    return res.status(200).json({
      todos,
      total: count,
      page,
      totalPages: Math.ceil(count / limit),
    });
  } catch (err) {
    next(err);
  }
};

// ─── PUT /todos/:id ────────────────────────────────────────────────────────────
const updateTodo = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const todo = await Todo.findByPk(id);
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found.' });
    }

    if (todo.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this todo.' });
    }

    const { title, completed } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (completed !== undefined) updates.completed = completed;

    await todo.update(updates);

    return res.status(200).json({
      message: 'Todo updated successfully.',
      todo,
    });
  } catch (err) {
    next(err);
  }
};

// ─── DELETE /todos/:id ─────────────────────────────────────────────────────────
const deleteTodo = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const todo = await Todo.findByPk(id);
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found.' });
    }

    if (todo.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this todo.' });
    }

    await todo.destroy();

    return res.status(200).json({ message: 'Todo deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { createTodo, getTodos, updateTodo, deleteTodo };
