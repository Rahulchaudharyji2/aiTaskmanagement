import { readFileSync } from 'node:fs';
import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import taskRoutes from './routes/taskRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const openApiSpec = JSON.parse(
  readFileSync(new URL('./docs/openapi.json', import.meta.url), 'utf8')
);

const app = express();

const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
app.use(
  cors({
    origin: corsOrigin,
  })
);

app.use(express.json());

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/tasks', taskRoutes);
app.use('/api/assistant', assistantRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
