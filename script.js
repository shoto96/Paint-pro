/**
 * Paint Pro — Editor de Desenho Profissional
 * Código organizado, modular e robusto.
 */

// ============================================================
//  ELEMENTOS DO DOM
// ============================================================
const mainCanvas = document.getElementById('main-canvas');
const gridCanvas = document.getElementById('grid-canvas');
const previewCanvas = document.getElementById('preview-canvas');
const ctx = mainCanvas.getContext('2d', { willReadFrequently: true });
const gridCtx = gridCanvas.getContext('2d');
const previewCtx = previewCanvas.getContext('2d');

const toolBtns = document.querySelectorAll('.tool-btn[data-tool]');
const brushSizeInput = document.getElementById('brush-size');
const sizeValue = document.getElementById('size-value');
const sizeDot = document.getElementById('size-dot');
const opacityInput = document.getElementById('opacity');
const opacityValue = document.getElementById('opacity-value');
const colorInput = document.getElementById('color-primary');
const colorPresets = document.querySelectorAll('.color-preset');
const colorHistory = document.getElementById('color-history');
const fillToggles = document.querySelectorAll('.toggle-btn[data-fill]');

const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnGrid = document.getElementById('btn-grid');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnOpen = document.getElementById('btn-open');
const btnSave = document.getElementById('btn-save');
const fileInput = document.getElementById('file-input');
const btnClear = document.getElementById('btn-clear');

const textModal = document.getElementById('text-modal');
const textInput = document.getElementById('text-input');
const textConfirm = document.getElementById('text-confirm');
const textCancel = document.getElementById('text-cancel');

const cursorPos = document.getElementById('cursor-pos');
const activeToolName = document.getElementById('active-tool-name');
const canvasSizeLabel = document.getElementById('canvas-size');

// ============================================================
//  ESTADO DA APLICAÇÃO
// ============================================================
const state = {
    tool: 'brush',
    brushSize: 5,
    opacity: 1.0,
    color: '#000000',
    isDrawing: false,
    fillShape: false,      // false = stroke, true = fill
    showGrid: false,
    startX: 0,
    startY: 0,
    snapshot: null,
    colorHistory: [],
    undoStack: [],
    redoStack: [],
    maxHistory: 40,
    textPos: null,
};

const TOOL_NAMES = {
    brush: 'Pincel',
    eraser: 'Borracha',
    spray: 'Spray',
    bucket: 'Balde de Tinta',
    line: 'Linha',
    rect: 'Retângulo',
    circle: 'Círculo',
    text: 'Texto',
    picker: 'Conta-gotas',
};

// ============================================================
//  INICIALIZAÇÃO
// ============================================================
function init() {
    // Configura contexto
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    previewCtx.lineCap = 'round';
    previewCtx.lineJoin = 'round';

    // Fundo branco
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, mainCanvas.width, mainCanvas.height);

    saveState();
    updateSizePreview();
    updateOpacity();
    updateToolUI();
    drawGrid();

    // Event listeners
    setupEventListeners();
    setupCanvasEvents();
    setupKeyboardShortcuts();
}

// ============================================================
//  UNDO / REDO
// ============================================================
function saveState() {
    if (state.undoStack.length >= state.maxHistory) {
        state.undoStack.shift();
    }
    state.undoStack.push(ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height));
    state.redoStack = [];
    updateUndoRedoButtons();
}

function undo() {
    if (state.undoStack.length <= 1) return;
    const current = state.undoStack.pop();
    state.redoStack.push(current);
    const previous = state.undoStack[state.undoStack.length - 1];
    ctx.putImageData(previous, 0, 0);
    updateUndoRedoButtons();
}

function redo() {
    if (state.redoStack.length === 0) return;
    const next = state.redoStack.pop();
    state.undoStack.push(next);
    ctx.putImageData(next, 0, 0);
    updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
    btnUndo.disabled = state.undoStack.length <= 1;
    btnRedo.disabled = state.redoStack.length === 0;
}

// ============================================================
//  FERRAMENTAS — DESENHO
// ============================================================
function getCanvasPos(e) {
    const rect = mainCanvas.getBoundingClientRect();
    const scaleX = mainCanvas.width / rect.width;
    const scaleY = mainCanvas.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
    };
}

function setContextStyles(targetCtx = ctx) {
    targetCtx.strokeStyle = state.color;
    targetCtx.fillStyle = state.color;
    targetCtx.lineWidth = state.brushSize;
    targetCtx.globalAlpha = state.opacity;
}

// --- Pincel ---
function startBrush(x, y) {
    setContextStyles();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y);
    ctx.stroke();
}

function moveBrush(x, y) {
    ctx.lineTo(x, y);
    ctx.stroke();
}

// --- Borracha ---
function startEraser(x, y) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, state.brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function moveEraser(x, y) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, state.brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// --- Spray ---
function spray(x, y) {
    setContextStyles();
    const density = state.brushSize * 2;
    const radius = state.brushSize;
    for (let i = 0; i < density; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * radius;
        const px = x + Math.cos(angle) * dist;
        const py = y + Math.sin(angle) * dist;
        ctx.fillRect(px, py, 1, 1);
    }
}

// --- Balde de Tinta (Flood Fill) ---
function floodFill(startX, startY, fillColor) {
    const imageData = ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height);
    const data = imageData.data;
    const width = mainCanvas.width;
    const height = mainCanvas.height;

    const startPos = (Math.floor(startY) * width + Math.floor(startX)) * 4;
    const startR = data[startPos];
    const startG = data[startPos + 1];
    const startB = data[startPos + 2];
    const startA = data[startPos + 3];

    const [fr, fg, fb, fa] = hexToRgba(fillColor, state.opacity);

    // Se a cor for igual, não faz nada
    if (startR === fr && startG === fg && startB === fb && startA === fa) return;

    const stack = [[Math.floor(startX), Math.floor(startY)]];
    const visited = new Uint8Array(width * height);

    function match(idx) {
        return data[idx] === startR && data[idx + 1] === startG &&
               data[idx + 2] === startB && data[idx + 3] === startA;
    }

    while (stack.length) {
        const [cx, cy] = stack.pop();
        const pos = (cy * width + cx) * 4;

        if (cx < 0 || cx >= width || cy < 0 || cy >= height) continue;
        if (visited[cy * width + cx]) continue;
        if (!match(pos)) continue;

        visited[cy * width + cx] = 1;
        data[pos] = fr;
        data[pos + 1] = fg;
        data[pos + 2] = fb;
        data[pos + 3] = fa;

        stack.push([cx + 1, cy]);
        stack.push([cx - 1, cy]);
        stack.push([cx, cy + 1]);
        stack.push([cx, cy - 1]);
    }

    ctx.putImageData(imageData, 0, 0);
}

function hexToRgba(hex, alpha = 1) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return [r, g, b, Math.round(alpha * 255)];
}

// --- Formas (com preview) ---
function startShape(x, y) {
    state.startX = x;
    state.startY = y;
    state.snapshot = ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height);
    setContextStyles(previewCtx);
}

function previewLine(x, y) {
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    previewCtx.beginPath();
    previewCtx.moveTo(state.startX, state.startY);
    previewCtx.lineTo(x, y);
    previewCtx.stroke();
}

function previewRect(x, y) {
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const w = x - state.startX;
    const h = y - state.startY;
    previewCtx.beginPath();
    previewCtx.rect(state.startX, state.startY, w, h);
    if (state.fillShape) {
        previewCtx.fill();
    } else {
        previewCtx.stroke();
    }
}

function previewCircle(x, y) {
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const radius = Math.sqrt((x - state.startX) ** 2 + (y - state.startY) ** 2);
    previewCtx.beginPath();
    previewCtx.arc(state.startX, state.startY, radius, 0, Math.PI * 2);
    if (state.fillShape) {
        previewCtx.fill();
    } else {
        previewCtx.stroke();
    }
}

function commitShape() {
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    ctx.drawImage(previewCanvas, 0, 0);
}

// --- Conta-gotas ---
function pickColor(x, y) {
    const pixel = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const hex = '#' + [pixel[0], pixel[1], pixel[2]]
        .map(v => v.toString(16).padStart(2, '0')).join('');
    setColor(hex);
}

// --- Texto ---
function startText(x, y) {
    state.textPos = { x, y };
    textModal.classList.add('show');
    textInput.value = '';
    textInput.focus();
}

function commitText() {
    const text = textInput.value.trim();
    if (!text || !state.textPos) return;
    setContextStyles();
    ctx.font = `${state.brushSize * 3 + 10}px Inter, sans-serif`;
    ctx.fillText(text, state.textPos.x, state.textPos.y);
    saveState();
    state.textPos = null;
    textModal.classList.remove('show');
}

// ============================================================
//  EVENTOS DO CANVAS
// ============================================================
function setupCanvasEvents() {
    mainCanvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const { x, y } = getCanvasPos(e);
        state.isDrawing = true;

        switch (state.tool) {
            case 'brush':
                startBrush(x, y);
                break;
            case 'eraser':
                startEraser(x, y);
                break;
            case 'spray':
                spray(x, y);
                break;
            case 'bucket':
                floodFill(x, y, state.color);
                saveState();
                state.isDrawing = false;
                break;
            case 'line':
            case 'rect':
            case 'circle':
                startShape(x, y);
                break;
            case 'picker':
                pickColor(x, y);
                state.isDrawing = false;
                break;
            case 'text':
                startText(x, y);
                state.isDrawing = false;
                break;
        }
    });

    window.addEventListener('mousemove', (e) => {
        const rect = mainCanvas.getBoundingClientRect();
        const scaleX = mainCanvas.width / rect.width;
        const scaleY = mainCanvas.height / rect.height;
        const canvasX = (e.clientX - rect.left) * scaleX;
        const canvasY = (e.clientY - rect.top) * scaleY;

        if (canvasX >= 0 && canvasX <= mainCanvas.width && canvasY >= 0 && canvasY <= mainCanvas.height) {
            cursorPos.textContent = `${Math.round(canvasX)}, ${Math.round(canvasY)} px`;
        }

        if (!state.isDrawing) return;
        const { x, y } = getCanvasPos(e);

        switch (state.tool) {
            case 'brush':
                moveBrush(x, y);
                break;
            case 'eraser':
                moveEraser(x, y);
                break;
            case 'spray':
                spray(x, y);
                break;
            case 'line':
                previewLine(x, y);
                break;
            case 'rect':
                previewRect(x, y);
                break;
            case 'circle':
                previewCircle(x, y);
                break;
        }
    });

    window.addEventListener('mouseup', () => {
        if (!state.isDrawing) return;
        state.isDrawing = false;

        if (['line', 'rect', 'circle'].includes(state.tool)) {
            commitShape();
        }

        if (['brush', 'eraser', 'spray'].includes(state.tool)) {
            saveState();
        }
    });

    // Touch support
    mainCanvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        const mouseEvent = new MouseEvent('mousedown', {
            clientX: touch.clientX,
            clientY: touch.clientY,
            button: 0,
        });
        mainCanvas.dispatchEvent(mouseEvent);
    }, { passive: false });

    mainCanvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        const mouseEvent = new MouseEvent('mousemove', {
            clientX: touch.clientX,
            clientY: touch.clientY,
        });
        window.dispatchEvent(mouseEvent);
    }, { passive: false });

    mainCanvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        const mouseEvent = new MouseEvent('mouseup', {});
        window.dispatchEvent(mouseEvent);
    }, { passive: false });
}

// ============================================================
//  UI E CONTROLES
// ============================================================
function setupEventListeners() {
    // Ferramentas
    toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tool = btn.dataset.tool;
            if (!tool) return;
            setTool(tool);
        });
    });

    // Tamanho do pincel
    brushSizeInput.addEventListener('input', (e) => {
        state.brushSize = parseInt(e.target.value);
        sizeValue.textContent = state.brushSize + 'px';
        updateSizePreview();
    });

    // Opacidade
    opacityInput.addEventListener('input', (e) => {
        state.opacity = parseInt(e.target.value) / 100;
        opacityValue.textContent = e.target.value + '%';
    });

    // Cor
    colorInput.addEventListener('input', (e) => {
        setColor(e.target.value);
    });

    colorPresets.forEach(btn => {
        btn.addEventListener('click', () => {
            setColor(btn.dataset.color);
        });
    });

    // Preenchimento
    fillToggles.forEach(btn => {
        btn.addEventListener('click', () => {
            fillToggles.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.fillShape = btn.dataset.fill === 'fill';
        });
    });

    // Undo / Redo
    btnUndo.addEventListener('click', undo);
    btnRedo.addEventListener('click', redo);

    // Grade
    btnGrid.addEventListener('click', () => {
        state.showGrid = !state.showGrid;
        btnGrid.classList.toggle('active', state.showGrid);
        document.body.classList.toggle('grid-visible', state.showGrid);
        drawGrid();
    });

    // Tela cheia
    btnFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    });

    // Limpar
    btnClear.addEventListener('click', () => {
        if (confirm('Tem certeza que deseja limpar o canvas?')) {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 1;
            ctx.fillRect(0, 0, mainCanvas.width, mainCanvas.height);
            saveState();
        }
    });

    // Salvar
    btnSave.addEventListener('click', () => {
        const link = document.createElement('a');
        link.download = `paint-pro-${Date.now()}.png`;
        link.href = mainCanvas.toDataURL('image/png');
        link.click();
    });

    // Abrir
    btnOpen.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                ctx.drawImage(img, 0, 0, mainCanvas.width, mainCanvas.height);
                saveState();
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
        fileInput.value = '';
    });

    // Modal de texto
    textConfirm.addEventListener('click', commitText);
    textCancel.addEventListener('click', () => {
        textModal.classList.remove('show');
        state.textPos = null;
    });
    textInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commitText();
        if (e.key === 'Escape') textCancel.click();
    });
}

function setTool(tool) {
    state.tool = tool;
    updateToolUI();
}

function updateToolUI() {
    toolBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tool === state.tool);
    });
    activeToolName.textContent = TOOL_NAMES[state.tool] || state.tool;

    // Cursor customizado por ferramenta
    document.body.className = '';
    if (state.tool === 'bucket') document.body.classList.add('tool-bucket');
    if (state.tool === 'text') document.body.classList.add('tool-text');
    if (state.tool === 'picker') document.body.classList.add('tool-picker');

    // Mostrar/esconder opção de preenchimento
    const fillSection = document.getElementById('fill-options');
    if (['rect', 'circle'].includes(state.tool)) {
        fillSection.style.display = 'block';
    } else {
        fillSection.style.display = 'none';
    }
}

function setColor(hex) {
    state.color = hex;
    colorInput.value = hex;
    addColorToHistory(hex);
}

function addColorToHistory(hex) {
    if (state.colorHistory.includes(hex)) return;
    state.colorHistory.unshift(hex);
    if (state.colorHistory.length > 12) state.colorHistory.pop();
    renderColorHistory();
}

function renderColorHistory() {
    colorHistory.innerHTML = '';
    state.colorHistory.forEach(hex => {
        const btn = document.createElement('button');
        btn.style.backgroundColor = hex;
        btn.title = hex;
        btn.addEventListener('click', () => setColor(hex));
        colorHistory.appendChild(btn);
    });
}

function updateSizePreview() {
    const size = Math.max(4, Math.min(40, state.brushSize));
    sizeDot.style.width = size + 'px';
    sizeDot.style.height = size + 'px';
}

function updateOpacity() {
    opacityValue.textContent = Math.round(state.opacity * 100) + '%';
    opacityInput.value = Math.round(state.opacity * 100);
}

// ============================================================
//  GRADE
// ============================================================
function drawGrid() {
    gridCtx.clearRect(0, 0, gridCanvas.width, gridCanvas.height);
    if (!state.showGrid) return;

    gridCtx.strokeStyle = 'rgba(150, 150, 150, 0.15)';
    gridCtx.lineWidth = 1;

    const step = 20;
    gridCtx.beginPath();
    for (let x = 0; x <= gridCanvas.width; x += step) {
        gridCtx.moveTo(x, 0);
        gridCtx.lineTo(x, gridCanvas.height);
    }
    for (let y = 0; y <= gridCanvas.height; y += step) {
        gridCtx.moveTo(0, y);
        gridCtx.lineTo(gridCanvas.width, y);
    }
    gridCtx.stroke();
}

// ============================================================
//  ATALHOS DE TECLADO
// ============================================================
function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        if (textModal.classList.contains('show')) return;

        const key = e.key.toLowerCase();
        const ctrl = e.ctrlKey || e.metaKey;

        if (ctrl && key === 'z') {
            e.preventDefault();
            undo();
            return;
        }
        if (ctrl && key === 'y') {
            e.preventDefault();
            redo();
            return;
        }
        if (ctrl && key === 's') {
            e.preventDefault();
            btnSave.click();
            return;
        }
        if (ctrl && key === 'o') {
            e.preventDefault();
            btnOpen.click();
            return;
        }

        switch (key) {
            case 'b': setTool('brush'); break;
            case 'e': setTool('eraser'); break;
            case 's': if (!ctrl) setTool('spray'); break;
            case 'f': setTool('bucket'); break;
            case 'l': setTool('line'); break;
            case 'r': setTool('rect'); break;
            case 'c': setTool('circle'); break;
            case 't': setTool('text'); break;
            case 'i': setTool('picker'); break;
            case 'g': btnGrid.click(); break;
            case '[': adjustSize(-1); break;
            case ']': adjustSize(1); break;
        }
    });
}

function adjustSize(delta) {
    let newSize = state.brushSize + delta;
    newSize = Math.max(1, Math.min(100, newSize));
    state.brushSize = newSize;
    brushSizeInput.value = newSize;
    sizeValue.textContent = newSize + 'px';
    updateSizePreview();
}

// ============================================================
//  INICIAR
// ============================================================
window.addEventListener('DOMContentLoaded', init);
