#!/bin/bash

# RAG Application Deployment Script

set -e

echo "🚀 Starting deployment..."

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: package.json not found. Please run this script from the project root."
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm run install:all

# Build frontend
echo "🔨 Building frontend..."
cd frontend
npm run build
cd ..

# Set production environment
export NODE_ENV=production

# Start the application
echo "🌟 Starting application..."
npm start

echo "✅ Deployment complete!"
echo "🌐 Application is running on http://localhost:3000" 