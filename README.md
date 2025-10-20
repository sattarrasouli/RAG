# 🤖 RAG Application (Express.js & Vue.js)

[![RAG Status](https://img.shields.io/badge/Architecture-RAG-3178C6?style=for-the-badge&logo=openai&logoColor=fff)](https://openai.com/)
[![Backend](https://img.shields.io/badge/Backend-Express.js-000000?style=for-the-badge&logo=express)](https://expressjs.com/)
[![Frontend](https://img.shields.io/badge/Frontend-Vue.js-42b883?style=for-the-badge&logo=vue.js)](https://vuejs.org/)
[![Code Style: Prettier](https://img.shields.io/badge/code%20style-prettier-ff69b4.svg?style=for-the-badge&logo=prettier)](https://prettier.io/)
[![License](https://img.shields.io/github/license/sattarrasouli/RAG?style=for-the-badge)](./LICENSE)
[![CI Status](https://img.shields.io/github/actions/workflow/status/sattarrasouli/RAG/main.yml?branch=main&label=Build%20Status&logo=githubactions)](https://github.com/sattarrasouli/RAG/actions)

A modern **Retrieval-Augmented Generation (RAG)** application built with an **Express.js** backend and **Vue.js** frontend. This application allows users to upload documents, process them into searchable vectors, and query them using natural language with AI-powered responses.

## 🚀 Features

- **Document Upload & Processing**: Support for PDF, DOCX, and TXT files
- **Vector Search**: Efficient similarity search using HNSW algorithm
- **AI-Powered Queries**: Natural language processing with OpenAI integration
- **Modern UI**: Responsive Vue.js frontend with real-time feedback
- **Security**: Rate limiting, CORS protection, and input validation
- **Scalable Architecture**: Modular backend with service layer pattern

## 🛠️ Tech Stack

### Backend
- **Express.js** - Web framework
- **OpenAI API** - AI language model integration
- **HNSW** - Vector similarity search
- **PDF-Parse & Mammoth** - Document processing
- **Winston** - Logging
- **Joi** - Input validation
- **Helmet & CORS** - Security middleware

### Frontend
- **Vue.js 3** - Progressive JavaScript framework
- **Vite** - Build tool and dev server
- **Axios** - HTTP client
- **Tailwind CSS** - Utility-first CSS framework

## 📋 Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- OpenAI API key

## 🚀 Quick Start

### 1. Clone the repository
```bash
git clone https://github.com/sattarrasouli/RAG.git
cd RAG
```

### 2. Install dependencies
```bash
npm run install:all
```

### 3. Environment Setup

Create `.env` files in both backend and frontend directories:

**Backend (.env)**
```env
PORT=3000
NODE_ENV=development
OPENAI_API_KEY=your_openai_api_key_here
FRONTEND_URL=http://localhost:5173
LOG_LEVEL=info
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

**Frontend (.env)**
```env
VITE_API_BASE_URL=http://localhost:3000/api
VITE_APP_TITLE=RAG Application
```

### 4. Start development servers
```bash
npm run dev
```

This will start both backend (port 3000) and frontend (port 5173) servers concurrently.

## 📁 Project Structure

```
rag-app/
├── backend/
│   ├── services/          # Business logic services
│   ├── utils/            # Utility functions
│   ├── data/             # Data storage
│   ├── routes/           # API routes
│   └── middleware/       # Express middleware
├── frontend/
│   ├── src/
│   │   ├── components/   # Vue components
│   │   ├── views/        # Page components
│   │   ├── services/     # API services
│   │   └── utils/        # Utility functions
│   └── public/           # Static assets
├── package.json          # Root package.json
└── README.md
```

## 🔧 Available Scripts

- `npm run dev` - Start both backend and frontend in development mode
- `npm run build` - Build both applications for production
- `npm run start` - Start both applications in production mode
- `npm run test` - Run tests for both applications
- `npm run lint` - Lint both applications
- `npm run format` - Format code with Prettier

## 📚 API Endpoints

### Documents
- `POST /api/documents/upload` - Upload and process documents
- `GET /api/documents` - List all documents
- `DELETE /api/documents/:id` - Delete a document

### Queries
- `POST /api/query` - Query documents with natural language
- `GET /api/query/history` - Get query history

### Health
- `GET /api/health` - Health check endpoint

## 🔒 Security Features

- Rate limiting to prevent abuse
- CORS protection
- Input validation with Joi
- Helmet.js for security headers
- File upload restrictions
- Environment variable protection

## 🧪 Testing

```bash
# Run backend tests
npm run test:backend

# Run frontend tests
npm run test:frontend

# Run all tests
npm test
```

## 🚀 Deployment

### Backend Deployment
1. Set environment variables for production
2. Build the application: `npm run build:backend`
3. Start the server: `npm run start:backend`

### Frontend Deployment
1. Update API base URL in environment variables
2. Build the application: `npm run build:frontend`
3. Deploy the `dist` folder to your hosting service

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

If you encounter any issues or have questions, please:

1. Check the [Issues](https://github.com/yourusername/rag-app/issues) page
2. Create a new issue with detailed information
3. Include error logs and steps to reproduce

## 🙏 Acknowledgments

- OpenAI for providing the language model API
- Vue.js team for the amazing framework
- Express.js community for the robust web framework 
