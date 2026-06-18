import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import EmojiPicker from 'emoji-picker-react';
import { 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  UploadCloud, 
  FileText, 
  Trash2, 
  Settings, 
  Send, 
  Smartphone, 
  Info,
  Clock,
  Layers,
  Image as ImageIcon,
  Edit2,
  Plus,
  RefreshCw,
  Clipboard,
  FileSpreadsheet
} from 'lucide-react';
import './App.css';

const BACKEND_URL = 'http://localhost:3001';

function App() {
  // Navigation
  const [activeTab, setActiveTab] = useState('manual'); // 'manual' | 'excel' | 'triggers'

  // Connection states
  const [isReady, setIsReady] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [connectionLoading, setConnectionLoading] = useState(true);

  // Configurations
  const [bulkDelay, setBulkDelay] = useState(2); // seconds
  const [autoResponseDelay, setAutoResponseDelay] = useState(2); // seconds

  // --- TAB 1: MANUAL SEND STATES ---
  const [manualNumbers, setManualNumbers] = useState('');
  const [manualMessage, setManualMessage] = useState('');
  const [manualMedia, setManualMedia] = useState(null);
  const [manualIsCaption, setManualIsCaption] = useState(true);
  const [manualDragActive, setManualDragActive] = useState(false);

  // --- TAB 2: EXCEL/CSV SEND STATES ---
  const [parsedHeaders, setParsedHeaders] = useState([]);
  const [parsedData, setParsedData] = useState([]);
  const [columnMappings, setColumnMappings] = useState({}); // { headerName: 'telefono'|'nombre'|'correo'|'monto'|'ignorada'|'custom' }
  const [customVariableNames, setCustomVariableNames] = useState({}); // { headerName: 'customName' }
  const [excelMessageTemplate, setExcelMessageTemplate] = useState('Hola {{nombre}}, un gusto saludarlo. Se ha enviado a su correo electrónico {{correo}} la información correspondiente a su trámite de {{monto}}.');
  const [excelMedia, setExcelMedia] = useState(null);
  const [excelIsCaption, setExcelIsCaption] = useState(true);
  const [defaultCountryCode, setDefaultCountryCode] = useState('');
  const [excelDragActive, setExcelDragActive] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // --- TAB 3: AUTO-RESPONSES (TRIGGERS) STATES ---
  const [triggers, setTriggers] = useState([]);
  const [triggerId, setTriggerId] = useState(null); // null for create, number for edit
  const [triggerWord, setTriggerWord] = useState('');
  const [triggerResponse, setTriggerResponse] = useState('');
  const [triggerMedia, setTriggerMedia] = useState(null);
  const [triggerIsCaption, setTriggerIsCaption] = useState(true);
  const [triggerDragActive, setTriggerDragActive] = useState(false);
  const [showTriggerForm, setShowTriggerForm] = useState(false);

  // Emoji Picker show/hide states
  const [showManualEmoji, setShowManualEmoji] = useState(false);
  const [showExcelEmoji, setShowExcelEmoji] = useState(false);
  const [showTriggerEmoji, setShowTriggerEmoji] = useState(false);

  // Global Send/Progress States
  const [isSending, setIsSending] = useState(false);
  const [sendResults, setSendResults] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');

  // Refs
  const manualFileRef = useRef(null);
  const excelFileRef = useRef(null);
  const triggerFileRef = useRef(null);
  const templateAreaRef = useRef(null);
  const manualMessageRef = useRef(null);
  const triggerResponseRef = useRef(null);

  // Load Status and Establish Sockets
  useEffect(() => {
    fetchStatus();

    const socket = io(BACKEND_URL);
    socket.on('ready', (ready) => {
      setIsReady(ready);
      if (ready) setQrCode('');
    });
    socket.on('qr', (qr) => {
      setQrCode(qr);
      if (qr) setIsReady(false);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Fetch triggers when active tab is 'triggers'
  useEffect(() => {
    if (activeTab === 'triggers') {
      fetchTriggers();
    }
  }, [activeTab]);

  const fetchStatus = () => {
    fetch(`${BACKEND_URL}/api/status`)
      .then(res => res.json())
      .then(data => {
        setIsReady(data.ready);
        setQrCode(data.qr);
        setAutoResponseDelay(data.autoResponseDelay || 2);
        setBulkDelay(data.bulkDelay || 2);
        setConnectionLoading(false);
      })
      .catch(err => {
        console.error('Error fetching status:', err);
        setConnectionLoading(false);
      });
  };

  const fetchTriggers = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auto-responses`);
      const data = await res.json();
      setTriggers(data);
    } catch (err) {
      console.error('Error loading triggers:', err);
    }
  };

  // Text formatting insertion helper
  const handleInsertFormat = (ref, char, stateSetter, currentValue) => {
    if (!ref.current) return;
    const start = ref.current.selectionStart;
    const end = ref.current.selectionEnd;
    const selectedText = currentValue.substring(start, end);
    
    let insertion = '';
    let cursorOffset = 0;
    if (selectedText) {
      insertion = `${char}${selectedText}${char}`;
      cursorOffset = insertion.length;
    } else {
      insertion = `${char}${char}`;
      cursorOffset = char.length; // place cursor in the middle
    }
    
    const newVal = currentValue.substring(0, start) + insertion + currentValue.substring(end);
    stateSetter(newVal);
    
    setTimeout(() => {
      ref.current.focus();
      ref.current.selectionStart = ref.current.selectionEnd = start + cursorOffset;
    }, 0);
  };

  // Emoji insertion helper
  const handleEmojiClick = (ref, emojiData, stateSetter, currentValue) => {
    if (!ref.current) return;
    const start = ref.current.selectionStart;
    const end = ref.current.selectionEnd;
    const emoji = emojiData.emoji;
    
    const newVal = currentValue.substring(0, start) + emoji + currentValue.substring(end);
    stateSetter(newVal);
    
    setTimeout(() => {
      ref.current.focus();
      ref.current.selectionStart = ref.current.selectionEnd = start + emoji.length;
    }, 0);
  };

  // Save Config to database
  const handleUpdateConfig = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          autoResponseDelay: Number(autoResponseDelay),
          bulkDelay: Number(bulkDelay)
        })
      });
      const data = await response.json();
      if (data.success) {
        setStatusMessage('Configuración guardada persistentemente.');
        setTimeout(() => setStatusMessage(''), 3000);
      }
    } catch (err) {
      console.error('Error saving config:', err);
      alert('Error de red al guardar la configuración');
    }
  };

  // Process File helper (Converts files to base64 object)
  const fileToBase64Obj = (file, callback) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Data = e.target.result.split(',')[1];
      callback({
        data: base64Data,
        mimetype: file.type,
        filename: file.name,
        size: (file.size / 1024).toFixed(1) + ' KB'
      });
    };
    reader.readAsDataURL(file);
  };

  // Clipboard Paste listener (captures Ctrl+V files globally)
  useEffect(() => {
    const handleGlobalPaste = (e) => {
      const items = (e.clipboardData || e.originalEvent.clipboardData).items;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1 || items[i].type.indexOf('pdf') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            if (activeTab === 'manual') {
              fileToBase64Obj(file, setManualMedia);
            } else if (activeTab === 'excel') {
              fileToBase64Obj(file, setExcelMedia);
            } else if (activeTab === 'triggers') {
              fileToBase64Obj(file, setTriggerMedia);
            }
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [activeTab]);

  // --- TAB 1: MANUAL BULK SEND SUBMIT ---
  const handleManualBulkSend = async (e) => {
    e.preventDefault();
    if (!manualNumbers.trim()) {
      alert('Por favor, ingresa los números.');
      return;
    }
    const numbersArray = manualNumbers
      .split(',')
      .map(n => n.trim())
      .filter(n => n.length > 0);

    setIsSending(true);
    setSendResults([]);

    try {
      const res = await fetch(`${BACKEND_URL}/api/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numbers: numbersArray,
          message: manualMessage,
          media: manualMedia,
          bulkDelay: Number(bulkDelay),
          isCaption: manualIsCaption,
          defaultCountryCode
        })
      });
      const data = await res.json();
      if (data.success) {
        setSendResults(data.results);
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error de conexión con el servidor.');
    } finally {
      setIsSending(false);
    }
  };

  // --- TAB 2: EXCEL/CSV & PASTE PROCESSING ---
  const autoDetectColumns = (headers, rows) => {
    const mapping = {};
    const sampleRow = rows[0] || {};
    
    headers.forEach(header => {
      const lowerHeader = header.toLowerCase();
      const val = String(sampleRow[header] || '').trim();
      
      if (lowerHeader.includes('tel') || lowerHeader.includes('cel') || lowerHeader.includes('num') || /^\+?\d[\d\s-]{7,14}$/.test(val)) {
        mapping[header] = 'telefono';
      } else if (val.includes('@') || lowerHeader.includes('mail') || lowerHeader.includes('cor')) {
        mapping[header] = 'correo';
      } else if (lowerHeader.includes('nom') || lowerHeader.includes('name') || lowerHeader.includes('clie')) {
        mapping[header] = 'nombre';
      } else if (lowerHeader.includes('mont') || lowerHeader.includes('prec') || lowerHeader.includes('pag') || lowerHeader.includes('amou') || /^\d+(\.\d+)?$/.test(val)) {
        mapping[header] = 'monto';
      } else {
        mapping[header] = 'ignorada';
      }
    });
    setColumnMappings(mapping);
  };

  const handleExcelUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheet];
      const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      
      if (rawData.length === 0) return;
      const headers = rawData[0].map((h, i) => String(h || '').trim() || `Columna ${i + 1}`);
      const rows = rawData.slice(1).map(row => {
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = row[i] !== undefined ? String(row[i]).trim() : '';
        });
        return obj;
      });
      
      setParsedHeaders(headers);
      setParsedData(rows);
      autoDetectColumns(headers, rows);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleCSVUpload = (file) => {
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.data && results.data.length > 0) {
          const headers = Object.keys(results.data[0]);
          setParsedHeaders(headers);
          setParsedData(results.data);
          autoDetectColumns(headers, results.data);
        }
      }
    });
  };

  const handlePasteExcel = (text) => {
    if (!text.trim()) return;
    const lines = text.split(/\r?\n/).map(line => line.split('\t'));
    const cleanLines = lines.filter(l => l.length > 0 && l.some(c => c.trim() !== ''));
    if (cleanLines.length === 0) return;

    const headers = cleanLines[0].map((h, i) => h.trim() || `Columna ${i + 1}`);
    const rows = cleanLines.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = row[i] !== undefined ? row[i].trim() : '';
      });
      return obj;
    });

    setParsedHeaders(headers);
    setParsedData(rows);
    autoDetectColumns(headers, rows);
  };

  const handleExcelDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setExcelDragActive(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        handleExcelUpload(file);
      } else if (file.name.endsWith('.csv')) {
        handleCSVUpload(file);
      } else {
        alert('Formato de archivo no soportado. Sube Excel o CSV.');
      }
    }
  };

  const insertVariablePlaceholder = (mappedType) => {
    if (!templateAreaRef.current) return;
    const start = templateAreaRef.current.selectionStart;
    const end = templateAreaRef.current.selectionEnd;
    const val = excelMessageTemplate;
    const placeholder = `{{${mappedType}}}`;
    const newVal = val.substring(0, start) + placeholder + val.substring(end);
    setExcelMessageTemplate(newVal);
    
    // Focus back & reposition cursor
    setTimeout(() => {
      templateAreaRef.current.focus();
      templateAreaRef.current.selectionStart = templateAreaRef.current.selectionEnd = start + placeholder.length;
    }, 0);
  };

  // Get mapped value for placeholder replacement in preview
  const getPreviewText = () => {
    if (parsedData.length === 0) return excelMessageTemplate;
    const firstRow = parsedData[0];
    let text = excelMessageTemplate;

    // Map columns from original header names to custom variable types
    Object.entries(columnMappings).forEach(([header, type]) => {
      if (type === 'custom') {
        const customName = customVariableNames[header];
        if (customName && customName.trim()) {
          const regex = new RegExp(`{{\\s*${customName.trim()}\\s*}}`, 'gi');
          text = text.replace(regex, firstRow[header] || '');
        }
      } else if (type !== 'ignorada' && type !== 'telefono') {
        const regex = new RegExp(`{{\\s*${type}\\s*}}`, 'gi');
        text = text.replace(regex, firstRow[header] || '');
      }
    });
    return text;
  };

  const handleExcelBulkSend = async (e) => {
    e.preventDefault();
    if (parsedData.length === 0) {
      alert('Primero carga o pega datos de un archivo de Excel/CSV.');
      return;
    }

    // Find telephone column
    const phoneHeader = Object.keys(columnMappings).find(key => columnMappings[key] === 'telefono');
    if (!phoneHeader) {
      alert('Debes asignar al menos una columna de tipo "telefono" para saber a qué números enviar.');
      return;
    }

    // Map rows to contact objects suitable for the backend
    const contacts = parsedData.map(row => {
      const vars = {};
      Object.entries(columnMappings).forEach(([header, type]) => {
        if (type === 'custom') {
          const customName = customVariableNames[header];
          if (customName && customName.trim()) {
            vars[customName.trim()] = row[header] || '';
          }
        } else if (type !== 'ignorada' && type !== 'telefono') {
          vars[type] = row[header] || '';
        }
      });
      return {
        number: row[phoneHeader],
        variables: vars
      };
    }).filter(c => c.number && c.number.trim().length > 0);

    if (contacts.length === 0) {
      alert('No se encontraron números telefónicos válidos en la columna asignada.');
      return;
    }

    setIsSending(true);
    setSendResults([]);

    try {
      const res = await fetch(`${BACKEND_URL}/api/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contacts,
          message: excelMessageTemplate,
          media: excelMedia,
          bulkDelay: Number(bulkDelay),
          isCaption: excelIsCaption,
          defaultCountryCode
        })
      });
      const data = await res.json();
      if (data.success) {
        setSendResults(data.results);
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error de conexión.');
    } finally {
      setIsSending(false);
    }
  };

  // --- TAB 3: AUTO-RESPONSES CRUD ---
  const handleSaveTrigger = async (e) => {
    e.preventDefault();
    if (!triggerWord.trim()) {
      alert('Escribe la palabra clave del disparador.');
      return;
    }

    const payload = {
      trigger_word: triggerWord,
      response_text: triggerResponse,
      media_data: triggerMedia ? triggerMedia.data : null,
      media_mimetype: triggerMedia ? triggerMedia.mimetype : null,
      media_filename: triggerMedia ? triggerMedia.filename : null,
      is_caption: triggerIsCaption
    };

    try {
      let res;
      if (triggerId) {
        // Edit mode
        res = await fetch(`${BACKEND_URL}/api/auto-responses/${triggerId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        // Create mode
        res = await fetch(`${BACKEND_URL}/api/auto-responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json();
      if (data.success) {
        fetchTriggers();
        clearTriggerForm();
        setShowTriggerForm(false);
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error guardando la auto-respuesta.');
    }
  };

  const handleEditTriggerClick = (rule) => {
    setTriggerId(rule.id);
    setTriggerWord(rule.trigger_word);
    setTriggerResponse(rule.response_text || '');
    setTriggerIsCaption(rule.is_caption === 1);
    if (rule.media_data) {
      setTriggerMedia({
        data: rule.media_data,
        mimetype: rule.media_mimetype,
        filename: rule.media_filename,
        size: 'Persistido en DB'
      });
    } else {
      setTriggerMedia(null);
    }
    setShowTriggerForm(true);
  };

  const handleDeleteTrigger = async (id) => {
    if (!confirm('¿Seguro que deseas eliminar este disparador?')) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/auto-responses/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        fetchTriggers();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const clearTriggerForm = () => {
    setTriggerId(null);
    setTriggerWord('');
    setTriggerResponse('');
    setTriggerMedia(null);
    setTriggerIsCaption(true);
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <Smartphone size={30} className="status-success pulse" />
          <h1>WhatsApp Chatbot & Bulk Dashboard</h1>
        </div>
        <div>
          {connectionLoading ? (
            <span className="badge badge-disconnected">Cargando estado...</span>
          ) : isReady ? (
            <span className="badge badge-connected">🟢 Conectado</span>
          ) : (
            <span className="badge badge-disconnected">🔴 Desconectado</span>
          )}
        </div>
      </header>

      {/* Tabs Menu */}
      <nav className="tabs-navigation">
        <button 
          className={`tab-btn ${activeTab === 'manual' ? 'active' : ''}`}
          onClick={() => { setActiveTab('manual'); setSendResults([]); }}
        >
          <Send size={18} /> Envíos Comunes
        </button>
        <button 
          className={`tab-btn ${activeTab === 'excel' ? 'active' : ''}`}
          onClick={() => { setActiveTab('excel'); setSendResults([]); }}
        >
          <FileSpreadsheet size={18} /> Envíos desde Excel
        </button>
        <button 
          className={`tab-btn ${activeTab === 'triggers' ? 'active' : ''}`}
          onClick={() => { setActiveTab('triggers'); setSendResults([]); }}
        >
          <Settings size={18} /> Auto-Respuestas
        </button>
      </nav>

      {/* Main Grid */}
      <div className="dashboard-grid">
        {/* Sidebar */}
        <div className="sidebar">
          {/* Connection Status Panel */}
          <div className="glass-panel slide-in">
            <h2 className="panel-title">
              <Smartphone size={18} /> WhatsApp Status
            </h2>
            <div className="qr-container">
              {isReady ? (
                <div style={{ color: 'var(--text-success)' }}>
                  <CheckCircle2 size={44} style={{ marginBottom: 12 }} />
                  <p style={{ fontWeight: 600 }}>¡Sesión Activa!</p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    El bot está listo y guardado persistentemente.
                  </p>
                </div>
              ) : qrCode ? (
                <div>
                  <div className="qr-box">
                    <QRCodeSVG value={qrCode} size={160} />
                  </div>
                  <p style={{ fontSize: '0.8rem', marginTop: 12, color: 'var(--text-muted)' }}>
                    Escanea este código QR con tu WhatsApp móvil para conectar.
                  </p>
                </div>
              ) : (
                <div className="qr-placeholder">
                  <Clock size={36} style={{ marginBottom: 12, color: 'var(--text-muted)', animation: 'pulse 2s infinite' }} />
                  <p>Esperando cliente de WhatsApp...</p>
                  <p style={{ fontSize: '0.7rem', marginTop: 4 }}>
                    Estableciendo conexión.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Time delay configs */}
          <div className="glass-panel slide-in">
            <h2 className="panel-title">
              <Settings size={18} /> Configurar Tiempos
            </h2>
            <div className="config-grid">
              <div className="form-group">
                <label>Envío Masivo (segundos)</label>
                <input 
                  type="number" 
                  min="0"
                  className="input-control" 
                  value={bulkDelay} 
                  onChange={(e) => setBulkDelay(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Escritura Auto-respuestas (segundos)</label>
                <input 
                  type="number" 
                  min="0"
                  className="input-control" 
                  value={autoResponseDelay} 
                  onChange={(e) => setAutoResponseDelay(e.target.value)}
                />
              </div>
              <button className="btn-save" onClick={handleUpdateConfig}>
                Guardar en BD
              </button>
              {statusMessage && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-success)', marginTop: 6, textAlign: 'center' }}>
                  {statusMessage}
                </p>
              )}
            </div>
          </div>

          {/* Keywords Info */}
          <div className="glass-panel info-box slide-in">
            <div className="info-box-title">
              <Info size={14} /> Triggers Activos
            </div>
            <p>
              El chatbot busca coincidencias directas en la base de datos local (SQLite) y simula el estado de escritura antes de contestar.
            </p>
            <div className="keyword-grid">
              {triggers.length > 0 ? (
                triggers.map((rule, idx) => (
                  <div key={idx} className="keyword-tag">{rule.trigger_word}</div>
                ))
              ) : (
                <div style={{ color: 'var(--text-muted)', gridColumn: 'span 2' }}>Ningún trigger activo.</div>
              )}
            </div>
          </div>
        </div>

        {/* Tab content panels */}
        <div className="main-content">
          {/* TAB 1: MANUAL COMMON BULK SEND */}
          {activeTab === 'manual' && (
            <div className="glass-panel slide-in">
              <h2 className="panel-title">
                <Send size={18} /> Envíos Comunes Masivos
              </h2>
              <form onSubmit={handleManualBulkSend}>
                <div className="form-group">
                  <label>Números de Destino (Separados por comas)</label>
                  <input 
                    type="text" 
                    placeholder="Ej: 34600000000, 34611111111" 
                    className="input-control"
                    value={manualNumbers}
                    onChange={(e) => setManualNumbers(e.target.value)}
                  />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Ingresa códigos de país correspondientes.
                  </span>
                </div>

                <div className="form-group" style={{ position: 'relative' }}>
                  <label>Mensaje de Texto</label>
                  <div className="textbar-actions">
                    <button type="button" className="textbar-btn" style={{ fontWeight: 'bold' }} onClick={() => handleInsertFormat(manualMessageRef, '*', setManualMessage, manualMessage)}>B</button>
                    <button type="button" className="textbar-btn" style={{ fontStyle: 'italic' }} onClick={() => handleInsertFormat(manualMessageRef, '_', setManualMessage, manualMessage)}>I</button>
                    <button type="button" className="textbar-btn" style={{ textDecoration: 'line-through' }} onClick={() => handleInsertFormat(manualMessageRef, '~', setManualMessage, manualMessage)}>S</button>
                    <button type="button" className="textbar-btn" style={{ fontFamily: 'monospace' }} onClick={() => handleInsertFormat(manualMessageRef, '```', setManualMessage, manualMessage)}>C</button>
                    <button type="button" className="textbar-btn" onClick={() => setShowManualEmoji(!showManualEmoji)}>😊</button>
                    
                    {showManualEmoji && (
                      <div className="emoji-picker-popover">
                        <EmojiPicker 
                          theme="dark" 
                          onEmojiClick={(emojiData) => {
                            handleEmojiClick(manualMessageRef, emojiData, setManualMessage, manualMessage);
                            setShowManualEmoji(false);
                          }} 
                        />
                      </div>
                    )}
                  </div>
                  <textarea 
                    ref={manualMessageRef}
                    placeholder="Escribe el mensaje..." 
                    className="input-control textbar-textarea"
                    value={manualMessage}
                    onChange={(e) => setManualMessage(e.target.value)}
                  />
                </div>

                {/* Dropzone */}
                <div className="form-group">
                  <label>Archivo Multimedia</label>
                  <div 
                    className={`dropzone-container ${manualDragActive ? 'drag-active' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setManualDragActive(true); }}
                    onDragLeave={() => setManualDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setManualDragActive(false);
                      if (e.dataTransfer.files[0]) fileToBase64Obj(e.dataTransfer.files[0], setManualMedia);
                    }}
                    onClick={() => manualFileRef.current.click()}
                  >
                    <input 
                      ref={manualFileRef}
                      type="file" 
                      style={{ display: 'none' }} 
                      onChange={(e) => fileToBase64Obj(e.target.files[0], setManualMedia)}
                      accept="image/*,application/pdf,video/*"
                    />
                    <UploadCloud size={28} className="dropzone-icon" />
                    <p className="dropzone-text">Arrastra, examina o presiona <b>Ctrl+V</b> para pegar captura.</p>
                  </div>

                  {manualMedia && (
                    <div className="preview-container">
                      <div className="preview-info">
                        {manualMedia.mimetype.startsWith('image/') ? (
                          <img src={`data:${manualMedia.mimetype};base64,${manualMedia.data}`} alt="preview" className="preview-thumbnail" />
                        ) : (
                          <div className="preview-placeholder-icon"><FileText size={20} /></div>
                        )}
                        <div className="preview-details">
                          <div className="preview-name">{manualMedia.filename}</div>
                          <div className="preview-size">{manualMedia.size}</div>
                        </div>
                      </div>
                      <button type="button" className="btn-remove" onClick={() => setManualMedia(null)}><Trash2 size={16} /></button>
                    </div>
                  )}
                </div>

                {manualMedia && (
                  <div className="toggle-row">
                    <div className="toggle-label">
                      <div className="toggle-title">Texto como Caption</div>
                      <div className="toggle-desc">Envía el texto integrado como descripción del archivo.</div>
                    </div>
                    <label className="switch">
                      <input type="checkbox" checked={manualIsCaption} onChange={(e) => setManualIsCaption(e.target.checked)} />
                      <span className="slider"></span>
                    </label>
                  </div>
                )}

                <button type="submit" className="btn-primary" disabled={isSending || !isReady}>
                  <Send size={16} />
                  {isSending ? 'Enviando Lote Masivo...' : 'Iniciar Envío Masivo'}
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: EXCEL/CSV & PASTE SEND WITH VARIABLES */}
          {activeTab === 'excel' && (
            <div className="glass-panel slide-in">
              <h2 className="panel-title">
                <FileSpreadsheet size={18} /> Carga Masiva con Plantillas Dinámicas
              </h2>
              
              {/* Optional Country Code input */}
              <div className="form-group" style={{ maxWidth: '300px' }}>
                <label>Código de País por Defecto (Opcional)</label>
                <input 
                  type="text" 
                  placeholder="Ej: +34 o 34" 
                  className="input-control"
                  value={defaultCountryCode}
                  onChange={(e) => setDefaultCountryCode(e.target.value)}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Se agregará al inicio del número si este no tiene código de país asignado.
                </span>
              </div>

              {/* Upload Dropzone */}
              <div className="form-group">
                <label>Paso 1: Cargar Excel (.xlsx, .xls) / CSV, o Pegar de Excel</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  
                  {/* Dropzone container */}
                  <div 
                    className={`dropzone-container ${excelDragActive ? 'drag-active' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setExcelDragActive(true); }}
                    onDragLeave={() => setExcelDragActive(false)}
                    onDrop={handleExcelDrop}
                    onClick={() => excelFileRef.current.click()}
                  >
                    <input 
                      ref={excelFileRef}
                      type="file" 
                      style={{ display: 'none' }} 
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
                          handleExcelUpload(file);
                        } else if (file && file.name.endsWith('.csv')) {
                          handleCSVUpload(file);
                        }
                      }}
                      accept=".xlsx,.xls,.csv"
                    />
                    <UploadCloud size={28} className="dropzone-icon" />
                    <p className="dropzone-text">Arrastra archivo Excel/CSV o haz click</p>
                  </div>

                  {/* Clipboard direct paste container */}
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <textarea 
                      placeholder="Pega aquí los datos copiados directamente de Excel (Ctrl+V)..." 
                      className="input-control paste-area"
                      value={pasteText}
                      onChange={(e) => {
                        setPasteText(e.target.value);
                        handlePasteExcel(e.target.value);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Column Mapping Table */}
              {parsedHeaders.length > 0 && (
                <div className="form-group slide-in">
                  <label>Paso 2: Mapear Columnas de Datos ({parsedData.length} registros cargados)</label>
                  <div className="mapping-table-wrapper">
                    <table className="mapping-table">
                      <thead>
                        <tr>
                          <th>Columna en Archivo</th>
                          <th>Primer Valor de Ejemplo</th>
                          <th>Asignar Tipo de Variable</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedHeaders.map((header) => (
                          <tr key={header}>
                            <td style={{ fontWeight: 600 }}>{header}</td>
                            <td style={{ color: 'var(--text-muted)' }}>{parsedData[0]?.[header] || ''}</td>
                            <td>
                              <select 
                                className="mapping-select"
                                value={columnMappings[header] || 'ignorada'}
                                onChange={(e) => setColumnMappings({
                                  ...columnMappings,
                                  [header]: e.target.value
                                })}
                              >
                                <option value="ignorada">❌ Ignorar columna</option>
                                <option value="telefono">📞 Teléfono (Destinatario)</option>
                                <option value="nombre">👤 nombre</option>
                                <option value="correo">📧 correo</option>
                                <option value="monto">💵 monto</option>
                                <option value="custom">✏️ Variable personalizada...</option>
                              </select>
                              {columnMappings[header] === 'custom' && (
                                <input 
                                  type="text"
                                  placeholder="nombre_variable"
                                  className="input-control"
                                  style={{ marginLeft: '8px', padding: '4px 8px', fontSize: '0.8rem', width: '130px', display: 'inline-block' }}
                                  value={customVariableNames[header] || ''}
                                  onChange={(e) => setCustomVariableNames({
                                    ...customVariableNames,
                                    [header]: e.target.value.replace(/[^a-zA-Z0-9_]/g, '')
                                  })}
                                />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Message template editor & Preview */}
              <div className="form-group" style={{ marginTop: '20px' }}>
                <label>Paso 3: Redactar Plantilla del Mensaje</label>
                
                {/* Variable Selector Button Bar */}
                <div className="variable-tags-container">
                  <span style={{ fontSize: '0.8rem', alignSelf: 'center', color: 'var(--text-muted)' }}>Insertar Variable:</span>
                  {Object.entries(columnMappings).map(([header, type]) => {
                    if (type === 'custom') {
                      const name = customVariableNames[header];
                      return name && name.trim() ? (
                        <button key={header} type="button" className="var-tag-btn" onClick={() => insertVariablePlaceholder(name.trim())}>
                          &#123;&#123;{name.trim()}&#125;&#125;
                        </button>
                      ) : null;
                    } else if (type !== 'ignorada' && type !== 'telefono') {
                      return (
                        <button key={header} type="button" className="var-tag-btn" onClick={() => insertVariablePlaceholder(type)}>
                          &#123;&#123;{type}&#125;&#125;
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>

                <div className="textbar-actions" style={{ marginTop: '8px' }}>
                  <button type="button" className="textbar-btn" style={{ fontWeight: 'bold' }} onClick={() => handleInsertFormat(templateAreaRef, '*', setExcelMessageTemplate, excelMessageTemplate)}>B</button>
                  <button type="button" className="textbar-btn" style={{ fontStyle: 'italic' }} onClick={() => handleInsertFormat(templateAreaRef, '_', setExcelMessageTemplate, excelMessageTemplate)}>I</button>
                  <button type="button" className="textbar-btn" style={{ textDecoration: 'line-through' }} onClick={() => handleInsertFormat(templateAreaRef, '~', setExcelMessageTemplate, excelMessageTemplate)}>S</button>
                  <button type="button" className="textbar-btn" style={{ fontFamily: 'monospace' }} onClick={() => handleInsertFormat(templateAreaRef, '```', setExcelMessageTemplate, excelMessageTemplate)}>C</button>
                  <button type="button" className="textbar-btn" onClick={() => setShowExcelEmoji(!showExcelEmoji)}>😊</button>
                  
                  {showExcelEmoji && (
                    <div className="emoji-picker-popover">
                      <EmojiPicker 
                        theme="dark" 
                        onEmojiClick={(emojiData) => {
                          handleEmojiClick(templateAreaRef, emojiData, setExcelMessageTemplate, excelMessageTemplate);
                          setShowExcelEmoji(false);
                        }} 
                      />
                    </div>
                  )}
                </div>
                <textarea 
                  ref={templateAreaRef}
                  className="input-control textbar-textarea"
                  style={{ minHeight: '110px' }}
                  value={excelMessageTemplate}
                  onChange={(e) => setExcelMessageTemplate(e.target.value)}
                />

                {/* Template live preview */}
                <div className="template-preview-card">
                  <div className="template-preview-title">Vista Previa Dinámica (Contacto 1)</div>
                  <div className="template-preview-body">
                    {getPreviewText()}
                  </div>
                </div>
              </div>

              {/* Upload media template options */}
              <div className="form-group">
                <label>Multimedia en Plantilla (Opcional)</label>
                <div 
                  className="dropzone-container"
                  style={{ padding: '16px' }}
                  onClick={() => excelFileRef.current.click()}
                >
                  <UploadCloud size={24} className="dropzone-icon" />
                  <p className="dropzone-text" style={{ fontSize: '0.8rem' }}>Arrastra o pega archivos multimedia para la plantilla</p>
                </div>
                {excelMedia && (
                  <div className="preview-container">
                    <div className="preview-info">
                      {excelMedia.mimetype.startsWith('image/') ? (
                        <img src={`data:${excelMedia.mimetype};base64,${excelMedia.data}`} alt="preview" className="preview-thumbnail" />
                      ) : (
                        <div className="preview-placeholder-icon"><FileText size={20} /></div>
                      )}
                      <div className="preview-details">
                        <div className="preview-name">{excelMedia.filename}</div>
                        <div className="preview-size">{excelMedia.size}</div>
                      </div>
                    </div>
                    <button type="button" className="btn-remove" onClick={() => setExcelMedia(null)}><Trash2 size={16} /></button>
                  </div>
                )}
              </div>

              {excelMedia && (
                <div className="toggle-row">
                  <div className="toggle-label">
                    <div className="toggle-title">Texto de Plantilla como Caption</div>
                    <div className="toggle-desc">Envía la descripción dinámica del contacto debajo del archivo.</div>
                  </div>
                  <label className="switch">
                    <input type="checkbox" checked={excelIsCaption} onChange={(e) => setExcelIsCaption(e.target.checked)} />
                    <span className="slider"></span>
                  </label>
                </div>
              )}

              {/* Bulk Send Button */}
              <button 
                className="btn-primary" 
                onClick={handleExcelBulkSend} 
                disabled={isSending || !isReady || parsedData.length === 0}
                style={{ marginTop: '16px' }}
              >
                <Send size={16} />
                {isSending ? 'Enviando Plantillas...' : 'Enviar Lote con Variables'}
              </button>
            </div>
          )}

          {/* TAB 3: AUTO-RESPONSES CRUD DB ENGINE */}
          {activeTab === 'triggers' && (
            <div className="glass-panel slide-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h2 className="panel-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  <Settings size={18} /> Gestor de Auto-Respuestas Persistentes
                </h2>
                <button 
                  className="btn-save" 
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', margin: 0 }}
                  onClick={() => { clearTriggerForm(); setShowTriggerForm(!showTriggerForm); }}
                >
                  <Plus size={16} /> {showTriggerForm ? 'Cancelar' : 'Nuevo Trigger'}
                </button>
              </div>

              {/* Trigger Creation/Edit Form */}
              {showTriggerForm && (
                <div className="trigger-form-panel slide-in">
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 12 }}>
                    {triggerId ? `Modificar Auto-respuesta (ID: ${triggerId})` : 'Añadir Nueva Auto-respuesta'}
                  </h3>
                  <form onSubmit={handleSaveTrigger}>
                    <div className="form-group">
                      <label>Palabra Clave (Disparador)</label>
                      <input 
                        type="text" 
                        placeholder="Ej: precio, contacto, catalogo" 
                        className="input-control"
                        value={triggerWord}
                        onChange={(e) => setTriggerWord(e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ position: 'relative' }}>
                      <label>Respuesta (Texto)</label>
                      <div className="textbar-actions">
                        <button type="button" className="textbar-btn" style={{ fontWeight: 'bold' }} onClick={() => handleInsertFormat(triggerResponseRef, '*', setTriggerResponse, triggerResponse)}>B</button>
                        <button type="button" className="textbar-btn" style={{ fontStyle: 'italic' }} onClick={() => handleInsertFormat(triggerResponseRef, '_', setTriggerResponse, triggerResponse)}>I</button>
                        <button type="button" className="textbar-btn" style={{ textDecoration: 'line-through' }} onClick={() => handleInsertFormat(triggerResponseRef, '~', setTriggerResponse, triggerResponse)}>S</button>
                        <button type="button" className="textbar-btn" style={{ fontFamily: 'monospace' }} onClick={() => handleInsertFormat(triggerResponseRef, '```', setTriggerResponse, triggerResponse)}>C</button>
                        <button type="button" className="textbar-btn" onClick={() => setShowTriggerEmoji(!showTriggerEmoji)}>😊</button>
                        
                        {showTriggerEmoji && (
                          <div className="emoji-picker-popover">
                            <EmojiPicker 
                              theme="dark" 
                              onEmojiClick={(emojiData) => {
                                handleEmojiClick(triggerResponseRef, emojiData, setTriggerResponse, triggerResponse);
                                setShowTriggerEmoji(false);
                              }} 
                            />
                          </div>
                        )}
                      </div>
                      <textarea 
                        ref={triggerResponseRef}
                        placeholder="Escribe la respuesta automática..." 
                        className="input-control textbar-textarea"
                        value={triggerResponse}
                        onChange={(e) => setTriggerResponse(e.target.value)}
                      />
                    </div>

                    {/* Trigger File input */}
                    <div className="form-group">
                      <label>Archivo Multimedia en Auto-respuesta (Opcional)</label>
                      <div 
                        className="dropzone-container"
                        style={{ padding: '16px' }}
                        onClick={() => triggerFileRef.current.click()}
                      >
                        <input 
                          ref={triggerFileRef}
                          type="file" 
                          style={{ display: 'none' }} 
                          onChange={(e) => fileToBase64Obj(e.target.files[0], setTriggerMedia)}
                          accept="image/*,application/pdf,video/*"
                        />
                        <UploadCloud size={24} className="dropzone-icon" />
                        <p className="dropzone-text" style={{ fontSize: '0.8rem' }}>Arrastra o haz click para asociar multimedia</p>
                      </div>
                      {triggerMedia && (
                        <div className="preview-container">
                          <div className="preview-info">
                            {triggerMedia.mimetype && triggerMedia.mimetype.startsWith('image/') ? (
                              <img src={`data:${triggerMedia.mimetype};base64,${triggerMedia.data}`} alt="preview" className="preview-thumbnail" />
                            ) : (
                              <div className="preview-placeholder-icon"><FileText size={20} /></div>
                            )}
                            <div className="preview-details">
                              <div className="preview-name">{triggerMedia.filename}</div>
                              <div className="preview-size">{triggerMedia.size}</div>
                            </div>
                          </div>
                          <button type="button" className="btn-remove" onClick={() => setTriggerMedia(null)}><Trash2 size={16} /></button>
                        </div>
                      )}
                    </div>

                    {triggerMedia && (
                      <div className="toggle-row">
                        <div className="toggle-label">
                          <div className="toggle-title">Respuesta como Caption del Archivo</div>
                          <div className="toggle-desc">Envía el texto como descripción integrada del archivo.</div>
                        </div>
                        <label className="switch">
                          <input type="checkbox" checked={triggerIsCaption} onChange={(e) => setTriggerIsCaption(e.target.checked)} />
                          <span className="slider"></span>
                        </label>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                        {triggerId ? 'Actualizar Regla' : 'Crear Regla en BD'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Triggers grid list */}
              <div className="triggers-list-grid">
                {triggers.length > 0 ? (
                  triggers.map((rule) => (
                    <div className="trigger-card slide-in" key={rule.id}>
                      <div className="trigger-details">
                        <div className="trigger-word-badge">{rule.trigger_word}</div>
                        <div className="trigger-text-content">{rule.response_text || '(Sin texto)'}</div>
                        {rule.media_data && (
                          <div className="trigger-media-indicator">
                            <ImageIcon size={14} />
                            <span>{rule.media_filename} ({rule.is_caption === 1 ? 'Caption' : 'Independiente'})</span>
                          </div>
                        )}
                      </div>
                      <div className="trigger-actions">
                        <button className="btn-action btn-action-edit" onClick={() => handleEditTriggerClick(rule)}>
                          <Edit2 size={14} /> Editar
                        </button>
                        <button className="btn-action btn-action-delete" onClick={() => handleDeleteTrigger(rule.id)}>
                          <Trash2 size={14} /> Eliminar
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ color: 'var(--text-muted)', gridColumn: 'span 3', textAlign: 'center', padding: '30px' }}>
                    Aún no hay auto-respuestas persistidas. ¡Crea tu primer trigger!
                  </div>
                )}
              </div>
            </div>
          )}

          {/* General Progress and sending results rendering */}
          {isSending && (
            <div className="glass-panel progress-panel slide-in">
              <div className="progress-header">
                <span>Enviando lote de mensajes...</span>
              </div>
              <div className="progress-bar-bg">
                <div className="progress-bar-fill pulse" style={{ width: '60%' }}></div>
              </div>
            </div>
          )}

          {sendResults.length > 0 && (
            <div className="glass-panel progress-panel slide-in">
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 12 }}>Resultados del Último Envío Masivo</h3>
              <div className="result-list">
                {sendResults.map((res, index) => (
                  <div className="result-item" key={index}>
                    <span>{res.number}</span>
                    {res.success ? (
                      <span className="status-tag status-success">Enviado</span>
                    ) : (
                      <span className="status-tag status-fail" title={res.error}>
                        Fallido ({res.error || 'error desconocido'})
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
