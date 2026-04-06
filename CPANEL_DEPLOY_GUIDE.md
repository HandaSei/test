# LeafLog cPanel Deployment Guide

## Overview
This guide will help you deploy LeafLog to cPanel hosting with your backup domain `nottusnbrew.com` and connect it to your NeonDB PostgreSQL database.

---

## Prerequisites
1. cPanel hosting account with Node.js support
2. Your domain `nottusnbrew.com` pointed to your hosting
3. SSH access to your cPanel (optional but recommended)

---

## Step 1: Domain Setup

### Point Domain to cPanel
1. Log in to your domain registrar
2. Update DNS records to point to your cPanel hosting:
   - **A Record**: `@` → Your cPanel IP address
   - **A Record**: `www` → Your cPanel IP address
3. Wait for DNS propagation (5 minutes to 24 hours)

---

## Step 2: Prepare Your Project

### Build the Project Locally First
```bash
# Install dependencies
npm install

# Build the project
npm run build
```

### Files to Upload to cPanel
Upload these files/folders to your cPanel `public_html` or a subdirectory:
```
dist/                    # Built server and client
package.json             # Dependencies
package-lock.json        # Lock file
.env.production          # Environment variables (RENAME to .env on server)
```

---

## Step 3: cPanel Setup

### Option A: Using cPanel File Manager
1. Log in to cPanel
2. Go to **File Manager**
3. Navigate to `public_html` (or create a subdomain folder)
4. Upload your project files via **Upload** button

### Option B: Using FTP/SFTP (Recommended)
1. Use FileZilla or any FTP client
2. Connect using your cPanel credentials
3. Upload files to `public_html/`

---

## Step 4: Setup Node.js Application in cPanel

1. Log in to cPanel
2. Find **"Setup Node.js App"** or **"Node.js"** section
3. Click **"Create Application"**
4. Configure:
   - **Node.js Version**: Select 20.x or higher
   - **Application Mode**: Production
   - **Application Root**: `public_html` (or your subdirectory)
   - **Application URL**: `nottusnbrew.com`
   - **Application Startup File**: `dist/index.cjs`
5. Click **Create**

---

## Step 5: Environment Variables

### Method 1: Using cPanel Node.js Interface
1. In the Node.js app settings, find **"Environment Variables"**
2. Add these variables:
```
NODE_ENV=production
DATABASE_URL=postgresql://neondb_owner:npg_pHj8TmUdKY3W@ep-shy-heart-al4bjz5g-pooler.c-3.eu-central-1.aws.neon.tech/neondb?sslmode=require
SESSION_SECRET=your-secure-random-string-here
PORT=3000
```

### Method 2: Using .env File
1. Rename `.env.production` to `.env` on the server
2. Edit the `.env` file with your secure session secret

---

## Step 6: Install Dependencies & Start

### Using cPanel Terminal (if available)
1. Open **Terminal** in cPanel
2. Navigate to your app folder:
```bash
cd ~/public_html
```
3. Install dependencies:
```bash
npm install --production
```
4. Restart the Node.js app from cPanel interface

### Using SSH (if you have access)
```bash
ssh your-cpanel-user@your-hosting-domain
cd ~/public_html
npm install --production
```

---

## Step 7: Configure .htaccess for Routing

Create/edit `.htaccess` file in `public_html`:

```apache
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  
  # Redirect HTTP to HTTPS
  RewriteCond %{HTTPS} off
  RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
  
  # Proxy all requests to Node.js app
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^(.*)$ http://127.0.0.1:3000/$1 [P,L]
</IfModule>
```

> **Note**: The port `3000` should match the PORT in your Node.js app settings in cPanel.

---

## Step 8: Database Schema Setup

### Run Migrations
You'll need to set up the database tables. You can do this by:

#### Option 1: Local Machine with Remote DB
```bash
# On your local machine, set the production database URL
export DATABASE_URL="postgresql://neondb_owner:npg_pHj8TmUdKY3W@ep-shy-heart-al4bjz5g-pooler.c-3.eu-central-1.aws.neon.tech/neondb?sslmode=require"
npm run db:push
```

#### Option 2: On Server (if drizzle-kit is available)
```bash
cd ~/public_html
npx drizzle-kit push
```

---

## Step 9: SSL/HTTPS Setup

1. In cPanel, go to **SSL/TLS** or **Let's Encrypt**
2. Issue/Install SSL certificate for `nottusnbrew.com`
3. Enable **Force HTTPS Redirect** if available

---

## Troubleshooting

### App Won't Start
1. Check Node.js version (must be 20.x+)
2. Check logs in cPanel Node.js interface
3. Verify all files uploaded correctly
4. Check file permissions (should be 644 for files, 755 for folders)

### Database Connection Issues
1. Verify `DATABASE_URL` is correct
2. Check if NeonDB allows connections from your cPanel IP
3. In NeonDB dashboard, add your cPanel IP to allowed IPs

### 502/503 Errors
1. Check if the port in `.htaccess` matches the Node.js app port
2. Restart the Node.js app from cPanel
3. Check if the app is listening on `0.0.0.0` or `127.0.0.1`

### CORS Errors
1. Update `server/index.ts` to add your domain to allowed origins
2. Or set the `ALLOWED_ORIGINS` environment variable

---

## Quick Checklist

- [ ] Domain DNS pointed to cPanel
- [ ] Project built with `npm run build`
- [ ] Files uploaded to `public_html`
- [ ] Node.js app created in cPanel
- [ ] Environment variables configured
- [ ] `.htaccess` file created
- [ ] Database migrations run
- [ ] SSL certificate installed
- [ ] App restarted and running

---

## Security Notes

⚠️ **IMPORTANT**: 
1. Change the `SESSION_SECRET` in `.env.production` to a secure random string!
2. Never commit `.env.production` with real credentials to Git
3. Keep your NeonDB credentials secure
4. Enable SSL/HTTPS for production

---

## Support

If you encounter issues:
1. Check cPanel error logs
2. Check Node.js app logs in cPanel
3. Verify all environment variables are set correctly
