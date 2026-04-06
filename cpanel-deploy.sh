#!/bin/bash

# LeafLog cPanel Deployment Script
# This script prepares your project for cPanel deployment

echo "=========================================="
echo "LeafLog cPanel Deployment Preparation"
echo "=========================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo -e "${RED}Error: package.json not found. Please run this script from the project root.${NC}"
    exit 1
fi

echo -e "${YELLOW}Step 1: Cleaning old builds...${NC}"
rm -rf dist/

echo -e "${YELLOW}Step 2: Installing dependencies...${NC}"
npm install
if [ $? -ne 0 ]; then
    echo -e "${RED}Error: npm install failed${NC}"
    exit 1
fi

echo -e "${YELLOW}Step 3: Building project...${NC}"
npm run build
if [ $? -ne 0 ]; then
    echo -e "${RED}Error: Build failed${NC}"
    exit 1
fi

echo -e "${YELLOW}Step 4: Creating deployment package...${NC}"
mkdir -p deploy/

# Copy necessary files
cp -r dist/ deploy/
cp package.json deploy/
cp package-lock.json deploy/
cp .env.production deploy/
cp .htaccess deploy/
cp CPANEL_DEPLOY_GUIDE.md deploy/

echo -e "${YELLOW}Step 5: Creating README for cPanel...${NC}"
cat > deploy/README.txt << 'EOF'
LeafLog Deployment Package
==========================

1. Upload all files in this folder to your cPanel public_html directory
2. Rename .env.production to .env and update the SESSION_SECRET
3. Follow the CPANEL_DEPLOY_GUIDE.md for detailed instructions

Quick Start:
- Go to cPanel > Setup Node.js App
- Create app with startup file: dist/index.cjs
- Set environment variables from .env file
- Install dependencies: npm install --production
- Start the app

Database:
Your app is configured to use NeonDB PostgreSQL.
Make sure migrations are run before first use.
EOF

echo -e "${GREEN}==========================================${NC}"
echo -e "${GREEN}Deployment package created in: deploy/${NC}"
echo -e "${GREEN}==========================================${NC}"
echo ""
echo "Next steps:"
echo "1. Upload the contents of the 'deploy/' folder to your cPanel public_html"
echo "2. Rename .env.production to .env and update SESSION_SECRET"
echo "3. Set up Node.js app in cPanel (see CPANEL_DEPLOY_GUIDE.md)"
echo "4. Install SSL certificate for https://nottusnbrew.com"
echo ""
echo -e "${YELLOW}Important: Change the SESSION_SECRET in .env before deploying!${NC}"
