"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteTask = exports.moveTask = exports.updateTask = exports.createTask = void 0;
const prisma_1 = __importDefault(require("../prisma"));
const createTask = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { title, description, priority, dueDate, assigneeId } = req.body;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        if (!title) {
            return res.status(400).json({ error: 'Task title is required.' });
        }
        // Verify membership
        const membership = await prisma_1.default.projectMember.findUnique({
            where: { projectId_userId: { projectId, userId: req.user.id } }
        });
        if (!membership) {
            return res.status(403).json({ error: 'Access denied.' });
        }
        // Get max order in TODO status to append it at the bottom
        const maxTask = await prisma_1.default.task.findFirst({
            where: { projectId, status: 'TODO' },
            orderBy: { order: 'desc' }
        });
        const order = maxTask ? maxTask.order + 1 : 0;
        const task = await prisma_1.default.task.create({
            data: {
                projectId,
                title,
                description,
                priority: priority || 'MEDIUM',
                dueDate: dueDate ? new Date(dueDate) : null,
                assigneeId: assigneeId || null,
                status: 'TODO',
                order
            },
            include: {
                assignee: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatarColor: true
                    }
                }
            }
        });
        // Notify assignee if assigned
        if (assigneeId && assigneeId !== req.user.id) {
            const project = await prisma_1.default.project.findUnique({ where: { id: projectId } });
            const notification = await prisma_1.default.notification.create({
                data: {
                    userId: assigneeId,
                    text: `You have been assigned to task "${task.title}" in project "${project?.name}" by ${req.user.name}`
                }
            });
            const io = req.app.get('io');
            if (io) {
                io.to(`user:${assigneeId}`).emit('notification_received', notification);
            }
        }
        // Broadcast new task to project room
        const io = req.app.get('io');
        if (io) {
            io.to(`project:${projectId}`).emit('task_created', task);
        }
        return res.status(201).json(task);
    }
    catch (error) {
        console.error('Create task error:', error);
        return res.status(500).json({ error: 'Server error creating task.' });
    }
};
exports.createTask = createTask;
const updateTask = async (req, res) => {
    try {
        const { taskId } = req.params;
        const { title, description, priority, dueDate, assigneeId, status } = req.body;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const existingTask = await prisma_1.default.task.findUnique({
            where: { id: taskId },
            include: { project: true }
        });
        if (!existingTask) {
            return res.status(404).json({ error: 'Task not found.' });
        }
        // Verify membership
        const membership = await prisma_1.default.projectMember.findUnique({
            where: { projectId_userId: { projectId: existingTask.projectId, userId: req.user.id } }
        });
        if (!membership) {
            return res.status(403).json({ error: 'Access denied.' });
        }
        // Update fields
        const updatedTask = await prisma_1.default.task.update({
            where: { id: taskId },
            data: {
                title: title !== undefined ? title : existingTask.title,
                description: description !== undefined ? description : existingTask.description,
                priority: priority !== undefined ? priority : existingTask.priority,
                dueDate: dueDate !== undefined ? (dueDate ? new Date(dueDate) : null) : existingTask.dueDate,
                assigneeId: assigneeId !== undefined ? (assigneeId || null) : existingTask.assigneeId,
                status: status !== undefined ? status : existingTask.status
            },
            include: {
                assignee: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatarColor: true
                    }
                }
            }
        });
        // Notify assignee if changed and newly assigned
        if (assigneeId && assigneeId !== existingTask.assigneeId && assigneeId !== req.user.id) {
            const notification = await prisma_1.default.notification.create({
                data: {
                    userId: assigneeId,
                    text: `You have been assigned to task "${updatedTask.title}" in project "${existingTask.project.name}" by ${req.user.name}`
                }
            });
            const io = req.app.get('io');
            if (io) {
                io.to(`user:${assigneeId}`).emit('notification_received', notification);
            }
        }
        // Broadcast updated task
        const io = req.app.get('io');
        if (io) {
            io.to(`project:${existingTask.projectId}`).emit('task_updated', updatedTask);
        }
        return res.json(updatedTask);
    }
    catch (error) {
        console.error('Update task error:', error);
        return res.status(500).json({ error: 'Server error updating task.' });
    }
};
exports.updateTask = updateTask;
const moveTask = async (req, res) => {
    try {
        const { taskId } = req.params;
        const { status, order, targetTasks } = req.body; // targetTasks: array of tasks with ordered IDs in the target column
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const task = await prisma_1.default.task.findUnique({
            where: { id: taskId }
        });
        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }
        // Verify membership
        const membership = await prisma_1.default.projectMember.findUnique({
            where: { projectId_userId: { projectId: task.projectId, userId: req.user.id } }
        });
        if (!membership) {
            return res.status(403).json({ error: 'Access denied.' });
        }
        // Update target task status
        await prisma_1.default.task.update({
            where: { id: taskId },
            data: { status, order }
        });
        // If targetTasks array is sent, update orders of all tasks in the list to maintain exact client positioning
        if (targetTasks && Array.isArray(targetTasks)) {
            const updatePromises = targetTasks.map((t, idx) => {
                return prisma_1.default.task.update({
                    where: { id: t.id },
                    data: { order: idx }
                });
            });
            await Promise.all(updatePromises);
        }
        // Retrieve all project tasks to synchronize state
        const allTasks = await prisma_1.default.task.findMany({
            where: { projectId: task.projectId },
            orderBy: { order: 'asc' },
            include: {
                assignee: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatarColor: true
                    }
                }
            }
        });
        // Broadcast board status movement
        const io = req.app.get('io');
        if (io) {
            io.to(`project:${task.projectId}`).emit('board_sync', {
                projectId: task.projectId,
                tasks: allTasks
            });
        }
        return res.json(allTasks);
    }
    catch (error) {
        console.error('Move task error:', error);
        return res.status(500).json({ error: 'Server error moving task.' });
    }
};
exports.moveTask = moveTask;
const deleteTask = async (req, res) => {
    try {
        const { taskId } = req.params;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const task = await prisma_1.default.task.findUnique({
            where: { id: taskId }
        });
        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }
        // Verify membership
        const membership = await prisma_1.default.projectMember.findUnique({
            where: { projectId_userId: { projectId: task.projectId, userId: req.user.id } }
        });
        if (!membership) {
            return res.status(403).json({ error: 'Access denied.' });
        }
        await prisma_1.default.task.delete({
            where: { id: taskId }
        });
        // Broadcast task deletion
        const io = req.app.get('io');
        if (io) {
            io.to(`project:${task.projectId}`).emit('task_deleted', {
                taskId,
                projectId: task.projectId
            });
        }
        return res.json({ success: true, taskId });
    }
    catch (error) {
        console.error('Delete task error:', error);
        return res.status(500).json({ error: 'Server error deleting task.' });
    }
};
exports.deleteTask = deleteTask;
