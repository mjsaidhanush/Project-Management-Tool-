"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addProjectMember = exports.getProjectDetails = exports.getProjects = exports.createProject = void 0;
const prisma_1 = __importDefault(require("../prisma"));
const createProject = async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        if (!name) {
            return res.status(400).json({ error: 'Project name is required.' });
        }
        const project = await prisma_1.default.project.create({
            data: {
                name,
                description,
                ownerId: req.user.id,
                members: {
                    create: {
                        userId: req.user.id,
                        role: 'OWNER'
                    }
                }
            },
            include: {
                members: {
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
                }
            }
        });
        return res.status(201).json(project);
    }
    catch (error) {
        console.error('Create project error:', error);
        return res.status(500).json({ error: 'Server error creating project.' });
    }
};
exports.createProject = createProject;
const getProjects = async (req, res) => {
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const projects = await prisma_1.default.project.findMany({
            where: {
                members: {
                    some: {
                        userId: req.user.id
                    }
                }
            },
            include: {
                members: {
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
                }
            },
            orderBy: {
                createdAt: 'desc'
            }
        });
        return res.json(projects);
    }
    catch (error) {
        console.error('Get projects error:', error);
        return res.status(500).json({ error: 'Server error retrieving projects.' });
    }
};
exports.getProjects = getProjects;
const getProjectDetails = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        // Verify membership
        const membership = await prisma_1.default.projectMember.findUnique({
            where: {
                projectId_userId: {
                    projectId,
                    userId: req.user.id
                }
            }
        });
        if (!membership) {
            return res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
        }
        const project = await prisma_1.default.project.findUnique({
            where: { id: projectId },
            include: {
                members: {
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
                },
                tasks: {
                    orderBy: {
                        order: 'asc'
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
                }
            }
        });
        return res.json(project);
    }
    catch (error) {
        console.error('Get project detail error:', error);
        return res.status(500).json({ error: 'Server error retrieving project details.' });
    }
};
exports.getProjectDetails = getProjectDetails;
const addProjectMember = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { email } = req.body;
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        if (!email) {
            return res.status(400).json({ error: 'Email is required.' });
        }
        // Verify current user is project member
        const currentMember = await prisma_1.default.projectMember.findUnique({
            where: {
                projectId_userId: {
                    projectId,
                    userId: req.user.id
                }
            }
        });
        if (!currentMember) {
            return res.status(403).json({ error: 'Access denied. You cannot manage members.' });
        }
        const project = await prisma_1.default.project.findUnique({ where: { id: projectId } });
        if (!project) {
            return res.status(404).json({ error: 'Project not found.' });
        }
        // Check if user exists
        const userToAdd = await prisma_1.default.user.findUnique({ where: { email } });
        if (!userToAdd) {
            return res.status(404).json({ error: 'No user registered with this email.' });
        }
        // Check if already a member
        const existingMember = await prisma_1.default.projectMember.findUnique({
            where: {
                projectId_userId: {
                    projectId,
                    userId: userToAdd.id
                }
            }
        });
        if (existingMember) {
            return res.status(400).json({ error: 'User is already a member of this project.' });
        }
        // Add member
        const newMember = await prisma_1.default.projectMember.create({
            data: {
                projectId,
                userId: userToAdd.id,
                role: 'MEMBER'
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
        // Create a database notification
        const notification = await prisma_1.default.notification.create({
            data: {
                userId: userToAdd.id,
                text: `You have been added to the project "${project.name}" by ${req.user.name}`
            }
        });
        // WebSockets integration
        const io = req.app.get('io');
        if (io) {
            // Notify the added user directly in their room
            io.to(`user:${userToAdd.id}`).emit('notification_received', notification);
            // Notify all current project members that a new user has joined
            io.to(`project:${projectId}`).emit('member_added', {
                projectId,
                member: newMember
            });
        }
        return res.status(201).json(newMember);
    }
    catch (error) {
        console.error('Add member error:', error);
        return res.status(500).json({ error: 'Server error adding member.' });
    }
};
exports.addProjectMember = addProjectMember;
