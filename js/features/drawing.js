/**
 * Drawing Canvas Workspace: Pointer Events (mouse + touch), coordinate scaling,
 * pen/eraser/rect/circle/straight-line tools, 25-step undo, paper color compositing,
 * and persisted Saved Drawings gallery.
 */
import { getNotes, subscribeState } from '../core/state.js';
import { parseNoteContent, escapeHtml } from '../core/content-format.js';
import { createNoteObject, saveNote, deleteNoteWithUndo } from '../data/notes-repository.js';
import { openImageLightbox } from '../ui/note-modal.js';
import { showToast } from '../core/toast.js';

const MAX_UNDO_STEPS = 25;

/** Initialize the Drawing Canvas workspace and persisted gallery. */
export function initDrawing() {
    const canvas = document.getElementById('drawing-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    if (!canvas || !ctx) return;

    const penColorPicker = document.getElementById('pen-color-picker');
    const penSizeRange = document.getElementById('pen-size-range');
    const brushSizeLabel = document.getElementById('brush-size-label');
    const eraserBtn = document.getElementById('eraser-btn');
    const penToolBtn = document.getElementById('pen-tool-btn');
    const rectToolBtn = document.getElementById('rect-tool-btn');
    const circleToolBtn = document.getElementById('circle-tool-btn');
    const straightLineToggle = document.getElementById('straight-line-toggle');
    const undoDrawBtn = document.getElementById('undo-draw-btn');
    const clearDrawBtn = document.getElementById('clear-draw-btn');
    const saveDrawingBtn = document.getElementById('save-drawing-btn');
    const drawingNotesInput = document.getElementById('drawing-notes-input');
    const drawingGalleryList = document.getElementById('drawing-gallery-list');
    const drawingImageInput = document.getElementById('drawing-image-input');
    const imageUnderlayBtn = document.getElementById('image-underlay-btn');

    let isDrawing = false;
    let startX = 0;
    let startY = 0;
    let strokeSnapshot = null;
    let undoStack = [];
    let activeTool = 'pen';
    let snapLine = false;
    let paperColor = '#ffffff';
    let underlayImg = null;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Number(penSizeRange?.value || 4);
    ctx.strokeStyle = penColorPicker?.value || '#378b54';
    canvas.style.backgroundColor = paperColor;

    const pushUndoSnapshot = () => {
        if (undoStack.length >= MAX_UNDO_STEPS) undoStack.shift();
        undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };

    // Initial blank snapshot so Undo works from the very first stroke
    pushUndoSnapshot();

    const setActiveToolButton = (tool) => {
        activeTool = tool;
        [penToolBtn, eraserBtn, rectToolBtn, circleToolBtn].forEach(b => b?.classList.remove('active'));
        if (tool === 'pen') penToolBtn?.classList.add('active');
        if (tool === 'eraser') eraserBtn?.classList.add('active');
        if (tool === 'rect') rectToolBtn?.classList.add('active');
        if (tool === 'circle') circleToolBtn?.classList.add('active');
    };
    setActiveToolButton('pen');

    const getCanvasCoords = (evt) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / (rect.width || canvas.width);
        const scaleY = canvas.height / (rect.height || canvas.height);
        return {
            x: (evt.clientX - rect.left) * scaleX,
            y: (evt.clientY - rect.top) * scaleY
        };
    };

    // Paper swatches
    const swatches = document.querySelectorAll('[data-paper]');
    swatches.forEach((swatch, idx) => {
        if (idx === 0) swatch.classList.add('active');
        swatch.addEventListener('click', () => {
            swatches.forEach(s => s.classList.remove('active'));
            swatch.classList.add('active');
            paperColor = swatch.getAttribute('data-paper') || '#ffffff';
            canvas.style.backgroundColor = paperColor;
        });
    });

    penColorPicker?.addEventListener('input', (e) => {
        if (activeTool !== 'eraser') ctx.strokeStyle = e.target.value;
    });
    penSizeRange?.addEventListener('input', (e) => {
        ctx.lineWidth = Number(e.target.value);
        if (brushSizeLabel) brushSizeLabel.textContent = `${e.target.value}px`;
    });

    penToolBtn?.addEventListener('click', () => {
        setActiveToolButton('pen');
        ctx.strokeStyle = penColorPicker?.value || '#378b54';
    });
    eraserBtn?.addEventListener('click', () => setActiveToolButton('eraser'));
    rectToolBtn?.addEventListener('click', () => setActiveToolButton('rect'));
    circleToolBtn?.addEventListener('click', () => setActiveToolButton('circle'));
    straightLineToggle?.addEventListener('click', () => {
        snapLine = !snapLine;
        straightLineToggle.classList.toggle('active', snapLine);
    });

    clearDrawBtn?.addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (underlayImg) ctx.drawImage(underlayImg, 0, 0, canvas.width, canvas.height);
        pushUndoSnapshot();
    });

    undoDrawBtn?.addEventListener('click', () => {
        if (undoStack.length > 1) {
            undoStack.pop();
            ctx.putImageData(undoStack[undoStack.length - 1], 0, 0);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (underlayImg) ctx.drawImage(underlayImg, 0, 0, canvas.width, canvas.height);
        }
    });

    imageUnderlayBtn?.addEventListener('click', () => drawingImageInput?.click());
    drawingImageInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                underlayImg = img;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                pushUndoSnapshot();
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    });

    // Pointer Events (unified mouse + touch + stylus)
    canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
        isDrawing = true;
        const pos = getCanvasCoords(e);
        startX = pos.x;
        startY = pos.y;
        strokeSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
    });

    canvas.addEventListener('pointermove', (e) => {
        if (!isDrawing) return;
        const { x, y } = getCanvasCoords(e);

        ctx.save();
        if (activeTool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = penColorPicker?.value || '#378b54';
        }

        if (activeTool === 'pen' || activeTool === 'eraser') {
            if (snapLine) {
                ctx.putImageData(strokeSnapshot, 0, 0);
                ctx.beginPath();
                ctx.moveTo(startX, startY);
                ctx.lineTo(x, y);
                ctx.stroke();
            } else {
                ctx.lineTo(x, y);
                ctx.stroke();
            }
        } else if (activeTool === 'rect') {
            ctx.putImageData(strokeSnapshot, 0, 0);
            ctx.strokeRect(startX, startY, x - startX, y - startY);
        } else if (activeTool === 'circle') {
            ctx.putImageData(strokeSnapshot, 0, 0);
            const radius = Math.hypot(x - startX, y - startY);
            ctx.beginPath();
            ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
            ctx.stroke();
        }
        ctx.restore();
    });

    const finishStroke = () => {
        if (!isDrawing) return;
        isDrawing = false;
        pushUndoSnapshot();
    };
    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);

    // Export canvas with paper background composited underneath
    const exportCompositedPng = () => {
        const temp = document.createElement('canvas');
        temp.width = canvas.width;
        temp.height = canvas.height;
        const tCtx = temp.getContext('2d');
        tCtx.fillStyle = paperColor;
        tCtx.fillRect(0, 0, temp.width, temp.height);
        tCtx.drawImage(canvas, 0, 0);
        return temp.toDataURL('image/png');
    };

    saveDrawingBtn?.addEventListener('click', async () => {
        const dataUrl = exportCompositedPng();
        const notesText = (drawingNotesInput?.value || '').trim();
        const content = `[img:${dataUrl}]${notesText ? `\nNotes: ${notesText}` : ''}`;
        const title = notesText ? notesText.slice(0, 32) : 'Canvas Drawing';

        await saveNote(createNoteObject(content, 'Drawing', title));
        if (drawingNotesInput) drawingNotesInput.value = '';
        showToast('Drawing saved', 'info', 2000);
    });

    // Render persisted Saved Drawings gallery from state
    const renderDrawingGallery = () => {
        if (!drawingGalleryList) return;
        drawingGalleryList.innerHTML = '';

        const drawings = getNotes()
            .filter(n => n.category === 'Drawing')
            .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

        if (drawings.length === 0) {
            drawingGalleryList.innerHTML = '<li style="justify-content:center;color:var(--text-secondary);font-size:12px;">No saved drawings yet</li>';
            return;
        }

        drawings.forEach((item, index) => {
            const { images } = parseNoteContent(item.content || '');
            const thumbSrc = images[0];
            if (!thumbSrc) return;

            const li = document.createElement('li');
            li.innerHTML = `
                <div class="drawing-gallery-item-info">
                    <img src="${thumbSrc}" alt="Saved drawing">
                    <span>${escapeHtml(item.title || `Drawing #${drawings.length - index}`)}</span>
                </div>
                <div class="gallery-actions">
                    <button class="gallery-load-btn" type="button" title="Load onto canvas"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="gallery-delete-btn" type="button" title="Delete drawing"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;

            li.querySelector('img')?.addEventListener('click', () => openImageLightbox(thumbSrc));
            li.querySelector('.gallery-load-btn')?.addEventListener('click', () => {
                const img = new Image();
                img.onload = () => {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    pushUndoSnapshot();
                    showToast('Drawing loaded onto canvas', 'info', 2000);
                };
                img.src = thumbSrc;
            });
            li.querySelector('.gallery-delete-btn')?.addEventListener('click', () => deleteNoteWithUndo(item.id));
            drawingGalleryList.appendChild(li);
        });
    };

    subscribeState((_, reason) => {
        if (['notes', 'auth'].includes(reason)) {
            renderDrawingGallery();
        }
    });
    renderDrawingGallery();
}
