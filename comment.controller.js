"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getComments = exports.addComment = void 0;
const prisma_1 = __importDefault(require("../prisma"));
const addComment = async (req, res) => {
    try {
        const { taskId } = req.params;
        const { text } = req.body;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        if (!text || !text.trim()) {
            return res.status(400).json({ error: 'Comment text cannot be empty.' });
        }
        const task = await prisma_1.default.task.findUnique({
            where: { id: taskId },
            include: { project: true }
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
        const comment = await prisma_1.default.comment.create({
            data: {
                taskId,
                userId: req.user.id,
                text
            },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatarColor: true
                    }
                }
            }
        });
        // Notify task assignee if the commenter is not the assignee
        const io = req.app.get('io');
        if (task.assigneeId && task.assigneeId !== req.user.id) {
            const notification = await prisma_1.default.notification.create({
                data: {
                    userId: task.assigneeId,
                    text: `${req.user.name} commented on your assigned task "${task.title}"`
                }
            });
            if (io) {
                io.to(`user:${task.assigneeId}`).emit('notification_received', notification);
            }
        }
        // Broadcast comment addition to all viewers in project room
        if (io) {
            io.to(`project:${task.projectId}`).emit('comment_added', comment);
        }
        return res.status(201).json(comment);
    }
    catch (error) {
        console.error('Add comment error:', error);
        return res.status(500).json({ error: 'Server error adding comment.' });
    }
};
exports.addComment = addComment;
const getComments = async (req, res) => {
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
        const comments = await prisma_1.default.comment.findMany({
            where: { taskId },
            orderBy: { createdAt: 'asc' },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatarColor: true
                    }
                }
            }
        });
        return res.json(comments);
    }
    catch (error) {
        console.error('Get comments error:', error);
        return res.status(500).json({ error: 'Server error retrieving comments.' });
    }
};
exports.getComments = getComments;
