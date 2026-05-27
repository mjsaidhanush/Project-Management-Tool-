"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const cors_1 = __importDefault(require("cors"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const project_routes_1 = __importDefault(require("./routes/project.routes"));
const task_routes_1 = __importDefault(require("./routes/task.routes"));
const comment_routes_1 = __importDefault(require("./routes/comment.routes"));
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
});
// Save io reference on app to use in controllers
app.set('io', io);
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// Routes
app.use('/api/auth', auth_routes_1.default);
app.use('/api/projects', project_routes_1.default);
app.use('/api/tasks', task_routes_1.default);
app.use('/api/comments', comment_routes_1.default);
// Socket.io Connection Logic
io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);
    // Join a project room
    socket.on('join_project', ({ projectId }) => {
        socket.join(`project:${projectId}`);
        console.log(`Socket ${socket.id} joined project room: project:${projectId}`);
    });
    // Leave a project room
    socket.on('leave_project', ({ projectId }) => {
        socket.leave(`project:${projectId}`);
        console.log(`Socket ${socket.id} left project room: project:${projectId}`);
    });
    // Join user room (for personal notifications)
    socket.on('join_user', ({ userId }) => {
        socket.join(`user:${userId}`);
        console.log(`Socket ${socket.id} joined personal room: user:${userId}`);
    });
    socket.on('disconnect', () => {
        console.log(`Socket disconnected: ${socket.id}`);
    });
});
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
