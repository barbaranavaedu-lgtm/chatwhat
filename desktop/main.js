const { app, BrowserWindow, utilityProcess } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

process.on('uncaughtException', (err) => {
  try {
    const crashLogPath = path.join(app.getPath('userData'), 'desktop-crash.log');
    fs.writeFileSync(crashLogPath, err.stack);
  } catch (e) {
    console.error('Failed to write crash log:', e);
  }
});

let mainWindow;
let backendProcess;

function startBackend() {
  const isPackaged = app.isPackaged;
  let backendPath = isPackaged 
    ? path.join(__dirname, 'backend/server.js')
    : path.join(__dirname, '../backend/server.js');
  let backendCwd = isPackaged
    ? path.join(__dirname, 'backend')
    : path.join(__dirname, '../backend');

  if (isPackaged) {
    backendPath = backendPath.replace('app.asar', 'app.asar.unpacked');
    backendCwd = backendCwd.replace('app.asar', 'app.asar.unpacked');
  }
  const userDataPath = app.getPath('userData');
  
  // Ensure the user data directory exists
  if (!fs.existsSync(userDataPath)) {
    fs.mkdirSync(userDataPath, { recursive: true });
  }

  const logFile = path.join(userDataPath, 'backend.log');
  const logStream = fs.createWriteStream(logFile, { flags: 'a' });
  logStream.write(`\n--- Starting Backend: ${new Date().toISOString()} ---\n`);

  // Start the backend server as an Electron utilityProcess (more reliable for ESM and packaged node files)
  backendProcess = utilityProcess.fork(backendPath, [], {
    cwd: backendCwd,
    env: { 
      ...process.env, 
      NODE_ENV: 'production',
      USER_DATA_PATH: userDataPath
    },
    stdio: 'pipe',
    sandbox: false
  });

  if (backendProcess.stdout) {
    backendProcess.stdout.on('data', (data) => {
      logStream.write(data);
    });
  }

  if (backendProcess.stderr) {
    backendProcess.stderr.on('data', (data) => {
      logStream.write(data);
    });
  }

  backendProcess.on('spawn', () => {
    logStream.write('Backend process successfully spawned via utilityProcess.\n');
  });

  backendProcess.on('exit', (code) => {
    logStream.write(`Process exited with code ${code}\n`);
  });
}


function checkBackendReady(callback) {
  const interval = setInterval(() => {
    http.get('http://localhost:3001/api/status', (res) => {
      if (res.statusCode === 200) {
        clearInterval(interval);
        callback();
      }
    }).on('error', () => {
      // Backend is not ready yet, keep waiting
    });
  }, 200);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    title: 'WhatsApp Chatbot & Bulk Dashboard',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Load the loading splash screen
  mainWindow.loadFile(path.join(__dirname, 'loading.html'));

  // Start Express + whatsapp-web.js backend
  startBackend();

  // Redirect to backend once ready (it serves the compiled frontend static files)
  checkBackendReady(() => {
    mainWindow.loadURL('http://localhost:3001');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('quit', () => {
  // Ensure the backend child process is killed on exit
  if (backendProcess) {
    backendProcess.kill();
  }
});
