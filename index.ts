import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import authRoutes from './routes/auth.routes';
import projectRoutes from './routes/project.routes';
import taskRoutes from './routes/task.routes';
import commentRoutes from './routes/comment.routes';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Save io reference on app to use in controllers
app.set('io', io);

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/comments', commentRoutes);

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
