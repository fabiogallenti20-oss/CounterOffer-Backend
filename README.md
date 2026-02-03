# 🎮 SkinSwap Backend

Backend server for the SkinSwap CS2 Trading Platform.

## Features

- ✅ Steam OAuth Authentication
- ✅ User profiles with levels & cosmetics
- ✅ Trade listings API
- ✅ SQLite database (easy setup)
- ✅ Session management

---

## 🚀 Quick Start

### Step 1: Open Terminal

- **Windows**: Press `Win + R`, type `cmd`, press Enter
- **Mac**: Press `Cmd + Space`, type `Terminal`, press Enter

### Step 2: Navigate to Project Folder

```bash
cd path/to/skinswap-backend
```

For example, if you put it on your Desktop:
```bash
# Windows
cd Desktop\skinswap-backend

# Mac
cd ~/Desktop/skinswap-backend
```

### Step 3: Install Dependencies

```bash
npm install
```

This will download all required packages. Wait until it finishes (may take 1-2 minutes).

### Step 4: Create Your .env File

1. Find the file `.env.example` in the project folder
2. Make a copy and rename it to `.env`
3. Open `.env` in VS Code and fill in your values:

```env
PORT=3000
SESSION_SECRET=make-up-a-random-string-here-abc123xyz
STEAM_API_KEY=your-steam-api-key-from-earlier
BASE_URL=http://localhost:3000
FRONTEND_URL=http://localhost:5500
```

### Step 5: Start the Server

```bash
npm run dev
```

You should see:
```
🎮 ================================
   SKINSWAP BACKEND SERVER
================================
✅ Server running on http://localhost:3000
✅ Steam login: http://localhost:3000/auth/steam
================================
```

### Step 6: Test It!

1. Open your browser
2. Go to: http://localhost:3000
3. Click "Login with Steam"
4. After logging in, you should see your Steam profile!

---

## 📁 Project Structure

```
skinswap-backend/
├── config/
│   ├── database.js    # SQLite database setup
│   └── passport.js    # Steam authentication
├── middleware/
│   └── auth.js        # Auth middleware
├── routes/
│   ├── auth.js        # Login/logout routes
│   ├── users.js       # User API
│   └── trades.js      # Trades API
├── public/
│   └── index.html     # Test page
├── .env               # Your secrets (don't share!)
├── .env.example       # Template
├── package.json       # Dependencies
├── server.js          # Main entry point
└── skinswap.db        # Database (created automatically)
```

---

## 🔌 API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/auth/steam` | Start Steam login |
| GET | `/auth/steam/callback` | Steam redirect (automatic) |
| GET | `/auth/status` | Check if logged in |
| GET | `/auth/logout` | Log out |

### Users

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/me` | Your profile (auth required) |
| GET | `/api/users/:id` | Get user by ID |
| PUT | `/api/users/me/cosmetics` | Update cosmetics (auth required) |
| GET | `/api/users/leaderboard/:type` | Get leaderboard |

### Trades

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/trades` | Get all trades |
| GET | `/api/trades/:id` | Get single trade |
| POST | `/api/trades` | Create trade (auth required) |
| PUT | `/api/trades/:id` | Update trade (owner only) |
| DELETE | `/api/trades/:id` | Delete trade (owner only) |

---

## 🛠️ Common Issues

### "npm is not recognized"
Node.js isn't installed properly. Re-download from https://nodejs.org

### "better-sqlite3" build error
You may need build tools:
- **Windows**: Run `npm install --global windows-build-tools` in admin terminal
- **Mac**: Run `xcode-select --install`

### Steam login doesn't work
- Check your Steam API key is correct in `.env`
- Make sure `BASE_URL` is `http://localhost:3000`

### Port 3000 already in use
Change `PORT=3001` in your `.env` file

---

## 🔒 Security Notes

- Never share your `.env` file
- Never commit `.env` to git
- Change `SESSION_SECRET` to something long and random
- In production, use HTTPS

---

## Next Steps

Once this is working:
1. Connect your frontend to this backend
2. Add real-time messaging with Socket.io
3. Integrate Steam inventory API
4. Deploy to a server (Railway, Render, etc.)
