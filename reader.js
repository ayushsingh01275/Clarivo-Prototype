/* ==========================================================================
   Clarivo Reader Engine
   - Built-in study materials + custom user library (localStorage)
   - Live Typography, Font family (Sans / Serif / OpenDyslexic), Contrast, Focus Mode
   - Web Speech API Text-to-Speech with speed, voice & block highlighting
   - File import: .txt/.md, .pdf (PDF.js + scanned fallback), Handwritten Notes OCR (Tesseract.js)
   ========================================================================== */

(function () {
  const SETTINGS_KEY = 'clarivo_reader_settings';
  const LIBRARY_KEY = 'clarivo_user_library';
  const ACTIVE_DOC_KEY = 'clarivo_active_doc';

  const DEFAULT_SETTINGS = {
    fontSize: 18,
    lineHeight: 1.65,
    letterSpacing: 0,
    fontFamily: 'sans',
    highContrast: false,
    focusMode: false,
    ttsRate: 1.0,
    ttsVoice: ''
  };

  // Built-in study materials (aligned with Reader & Explore pages)
  const BUILTIN_DOCS = [
    {
      id: 'understanding-basics',
      chapter: 'Chapter 01',
      title: 'Understanding the Basics',
      category: 'Technology',
      pages: [
        [
          { type: 'p', text: 'Learning is a process of acquiring knowledge, skills and understanding through experience, study and exploration.' },
          { type: 'p', text: 'Every learner has a different way of processing information. A comfortable reading experience can make studying more accessible.' },
          { type: 'h3', text: 'Key Takeaways' },
          {
            type: 'ul',
            items: [
              'Learning can happen in different ways.',
              'Reading preferences are individual.',
              'Accessibility supports independent learning.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Digital reading tools give students control over how text appears on screen. Adjusting text size, line spacing, and contrast reduces visual fatigue during long study sessions.' },
          { type: 'p', text: 'When combined with Text-to-Speech, learners can reinforce understanding by listening while following highlighted paragraphs.' },
          { type: 'h3', text: 'Try Customizing Now' },
          {
            type: 'ul',
            items: [
              'Switch to the Dyslexic font option in the right panel.',
              'Toggle Dark Mode or High Contrast for stronger visual clarity.',
              'Turn on Focus Mode and click any paragraph to highlight it.'
            ]
          }
        ],
        [
          { type: 'p', text: 'You can also bring your own study materials into Clarivo. Use the "+ Add Material" button to paste lecture notes, upload .txt or .pdf files, or scan handwritten notes with OCR.' },
          { type: 'p', text: 'All of your preferences and saved materials remain stored locally in your browser so you can resume right where you left off.' }
        ]
      ]
    },
    {
      id: 'intro-science',
      chapter: 'Science • Study Material',
      title: 'Introduction to Science',
      category: 'Science',
      pages: [
        [
          { type: 'p', text: 'Science is a systematic way of building and organizing knowledge about the natural world through observation, questioning, and experimentation.' },
          { type: 'p', text: 'Instead of accepting claims without evidence, scientific inquiry tests ideas against measurable observations so conclusions can be verified and improved over time.' },
          { type: 'h3', text: 'Core Steps of the Scientific Method' },
          {
            type: 'ul',
            items: [
              'Observe a phenomenon and ask a clear question.',
              'Form a testable hypothesis to explain what might happen.',
              'Run controlled experiments and record evidence carefully.',
              'Analyze results and share findings for peer review.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Modern science spans physics, chemistry, biology, and earth sciences. Each branch uses shared principles of measurement, reproducibility, and logical reasoning.' },
          { type: 'p', text: 'Accessible study formats help every student engage with scientific concepts without barriers caused by dense textbook layouts.' }
        ]
      ]
    },
    {
      id: 'digital-learning',
      chapter: 'Technology • Study Material',
      title: 'Digital Learning Basics',
      category: 'Technology',
      pages: [
        [
          { type: 'p', text: 'Digital learning uses computers, tablets, and web technologies to deliver flexible educational content that students can explore at their own pace.' },
          { type: 'p', text: 'Under the vision of Digital Bharat for Inclusive Learning, accessible interfaces ensure that students with visual impairments, reading differences, or auditory preferences are never left behind.' },
          { type: 'h3', text: 'Pillars of Accessible EdTech' },
          {
            type: 'ul',
            items: [
              'Perceivable text with customizable contrast and sizing.',
              'Operable navigation that works cleanly with a keyboard.',
              'Multi-modal support combining visual reading with audio narration.'
            ]
          }
        ],
        [
          { type: 'p', text: 'By separating raw study content from rigid fixed layouts, platforms like Clarivo allow one document to serve many different learning styles.' }
        ]
      ]
    },
    {
      id: 'math-essentials',
      chapter: 'Mathematics • Study Material',
      title: 'Mathematics Essentials',
      category: 'Mathematics',
      pages: [
        [
          { type: 'p', text: 'Mathematics is the study of numbers, patterns, structures, and logical relationships. It provides a universal language for describing quantities and change.' },
          { type: 'p', text: 'Clear spacing between symbols and lines is especially important in mathematics, where closely packed digits or steps can easily be misread.' },
          { type: 'h3', text: 'Foundational Areas' },
          {
            type: 'ul',
            items: [
              'Arithmetic: operations with whole numbers, fractions, and ratios.',
              'Algebra: using variables to represent unknown quantities and rules.',
              'Geometry: reasoning about shapes, angles, area, and space.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Tip: Increase letter spacing slightly in Reading Settings when reviewing formulas or multi-step numerical problems to keep every character distinct.' }
        ]
      ]
    }
  ];

  // Configure PDF.js worker if loaded
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  let settings = loadSettings();
  let userDocs = loadUserDocs();
  let currentDoc = null;
  let currentPageIdx = 0;

  // TTS State
  let ttsActive = false;
  let ttsSpeaking = false;
  let ttsQueue = [];
  let ttsIndex = 0;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {}
  }

  function loadUserDocs() {
    try {
      const raw = localStorage.getItem(LIBRARY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveUserDocs() {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(userDocs));
    } catch (e) {}
  }

  function getAllDocs() {
    return [...userDocs, ...BUILTIN_DOCS];
  }

  function chunkPlainTextIntoPages(text) {
    const paragraphs = text
      .split(/\r?\n\s*\r?\n|\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (paragraphs.length === 0) {
      return [[{ type: 'p', text: 'No readable text found in this document.' }]];
    }

    const pages = [];
    let currentBlocks = [];
    let charCount = 0;

    paragraphs.forEach((para) => {
      currentBlocks.push({ type: 'p', text: para });
      charCount += para.length;
      if (currentBlocks.length >= 6 || charCount >= 1100) {
        pages.push(currentBlocks);
        currentBlocks = [];
        charCount = 0;
      }
    });

    if (currentBlocks.length > 0) {
      pages.push(currentBlocks);
    }
    return pages;
  }

  function padZero(num) {
    return num < 10 ? '0' + num : String(num);
  }

  // DOM References
  const chapterEl = document.getElementById('reader-chapter');
  const titleEl = document.getElementById('reader-title');
  const contentEl = document.getElementById('reader-content');
  const editorStatusEl = document.getElementById('editor-status');
  const prevPageBtn = document.getElementById('prev-page-btn');
  const nextPageBtn = document.getElementById('next-page-btn');
  const pageIndicatorEl = document.getElementById('page-indicator');

  function updateEmptyStates() {
    if (titleEl) {
      titleEl.classList.toggle('is-empty', titleEl.textContent.trim() === '');
    }
    if (contentEl) {
      contentEl.classList.toggle('is-empty', contentEl.textContent.trim() === '');
    }
  }

  function setEditorStatus(label) {
    if (editorStatusEl) {
      editorStatusEl.textContent = label;
    }
  }

  function serializeContentBlocks() {
    if (!contentEl) return [{ type: 'p', text: '' }];
    const blocks = [];

    contentEl.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.replace(/\u00a0/g, ' ').trim();
        if (text) blocks.push({ type: 'p', text });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const tag = node.tagName.toUpperCase();
      if (tag === 'H3') {
        const text = node.textContent.trim();
        if (text) blocks.push({ type: 'h3', text });
      } else if (tag === 'UL' || tag === 'OL') {
        const items = Array.from(node.querySelectorAll('li'))
          .map((li) => li.textContent.trim())
          .filter(Boolean);
        if (items.length > 0) blocks.push({ type: 'ul', items });
      } else {
        const text = node.textContent.replace(/\u00a0/g, ' ').trim();
        if (text) blocks.push({ type: 'p', text });
      }
    });

    return blocks.length > 0 ? blocks : [{ type: 'p', text: '' }];
  }

  function ensureEditableCustomDoc() {
    if (!currentDoc || currentDoc.isCustom) return;
    const cloned = {
      id: 'user-' + Date.now(),
      chapter: (currentDoc.chapter || 'Study Material') + ' (Edited)',
      title: currentDoc.title,
      category: 'Personal',
      isCustom: true,
      pages: JSON.parse(JSON.stringify(currentDoc.pages))
    };
    userDocs.unshift(cloned);
    currentDoc = cloned;
    chapterEl.textContent = cloned.chapter;
    try {
      localStorage.setItem(ACTIVE_DOC_KEY, cloned.id);
    } catch (e) {}
  }

  function syncEditsFromDOM() {
    if (!currentDoc || !contentEl) return;
    ensureEditableCustomDoc();
    currentDoc.title = (titleEl.textContent || '').trim() || 'Untitled Notes';
    currentDoc.pages[currentPageIdx] = serializeContentBlocks();
    saveUserDocs();
    updateEmptyStates();
    setEditorStatus('Saved');
  }

  function updateActiveFocusParagraph() {
    if (!contentEl) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node = sel.anchorNode;
    while (node && node !== contentEl) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toUpperCase() === 'P') {
        contentEl.querySelectorAll('p').forEach((el) => el.classList.remove('focus-active'));
        node.classList.add('focus-active');
        return;
      }
      node = node.parentNode;
    }
  }

  function insertPlainTextAtSelection(plainText) {
    if (document.queryCommandSupported && document.queryCommandSupported('insertText')) {
      document.execCommand('insertText', false, plainText);
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(plainText);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function renderCurrentPage() {
    if (!currentDoc || !contentEl) return;

    stopSpeech();

    const totalPages = currentDoc.pages.length;
    if (currentPageIdx < 0) currentPageIdx = 0;
    if (currentPageIdx >= totalPages) currentPageIdx = totalPages - 1;

    chapterEl.textContent = currentDoc.chapter || 'Study Material';
    titleEl.textContent = currentDoc.title || '';

    contentEl.innerHTML = '';
    const blocks = currentDoc.pages[currentPageIdx] || [];

    blocks.forEach((block, idx) => {
      if (block.type === 'h3') {
        const h3 = document.createElement('h3');
        h3.textContent = block.text;
        contentEl.appendChild(h3);
      } else if (block.type === 'ul') {
        const ul = document.createElement('ul');
        (block.items || []).forEach((item) => {
          const li = document.createElement('li');
          li.textContent = item;
          ul.appendChild(li);
        });
        contentEl.appendChild(ul);
      } else {
        const p = document.createElement('p');
        if (block.text) {
          p.textContent = block.text;
        } else {
          p.appendChild(document.createElement('br'));
        }
        p.dataset.blockIndex = String(idx);
        contentEl.appendChild(p);
      }
    });

    if (contentEl.childNodes.length === 0) {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      contentEl.appendChild(p);
    }

    // Highlight first paragraph in Focus Mode
    const firstP = contentEl.querySelector('p');
    if (firstP) firstP.classList.add('focus-active');

    updateEmptyStates();
    setEditorStatus('Editable');

    pageIndicatorEl.textContent = `Page ${padZero(currentPageIdx + 1)} of ${padZero(totalPages)}`;
    prevPageBtn.disabled = currentPageIdx === 0;
    nextPageBtn.disabled = currentPageIdx >= totalPages - 1;
  }

  function clearReaderWorkspace() {
    stopSpeech();
    if (currentDoc && currentDoc.isCustom && currentDoc.chapter === 'Scratchpad') {
      currentDoc.title = '';
      currentDoc.pages = [[{ type: 'p', text: '' }]];
      currentPageIdx = 0;
      saveUserDocs();
      renderCurrentPage();
    } else {
      const blankDoc = {
        id: 'user-' + Date.now(),
        chapter: 'Scratchpad',
        title: '',
        category: 'Personal',
        isCustom: true,
        pages: [[{ type: 'p', text: '' }]]
      };
      userDocs.unshift(blankDoc);
      saveUserDocs();
      openDocument(blankDoc.id);
    }
    setEditorStatus('Cleared — start typing');
    if (contentEl) {
      contentEl.focus();
    }
  }

  function openDocument(docId) {
    const found = getAllDocs().find((d) => d.id === docId) || BUILTIN_DOCS[0];
    currentDoc = found;
    currentPageIdx = 0;
    try {
      localStorage.setItem(ACTIVE_DOC_KEY, found.id);
    } catch (e) {}
    renderCurrentPage();
  }

  function applySettingsToUI() {
    if (!contentEl) return;

    contentEl.style.fontSize = settings.fontSize + 'px';
    contentEl.style.lineHeight = String(settings.lineHeight);
    contentEl.style.letterSpacing = settings.letterSpacing + 'px';

    contentEl.classList.remove('font-sans', 'font-serif', 'font-dyslexic');
    contentEl.classList.add('font-' + settings.fontFamily);

    document.getElementById('font-size-val').textContent = settings.fontSize + 'px';
    document.getElementById('line-height-val').textContent = settings.lineHeight.toFixed(2);
    document.getElementById('letter-spacing-val').textContent = settings.letterSpacing.toFixed(1) + 'px';

    document.querySelectorAll('.font-choice-btn[data-font]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-font') === settings.fontFamily);
    });

    document.body.classList.toggle('high-contrast', Boolean(settings.highContrast));
    const hcSwitch = document.getElementById('hc-switch');
    hcSwitch.setAttribute('aria-checked', String(Boolean(settings.highContrast)));
    hcSwitch.closest('.toggle-row').classList.toggle('is-on', Boolean(settings.highContrast));

    document.body.classList.toggle('focus-mode', Boolean(settings.focusMode));
    const focusSwitch = document.getElementById('focus-switch');
    focusSwitch.setAttribute('aria-checked', String(Boolean(settings.focusMode)));
    focusSwitch.closest('.toggle-row').classList.toggle('is-on', Boolean(settings.focusMode));

    const ttsRateEl = document.getElementById('tts-rate');
    const ttsRateValEl = document.getElementById('tts-rate-val');
    if (ttsRateEl && ttsRateValEl) {
      ttsRateEl.value = String(settings.ttsRate);
      ttsRateValEl.textContent = settings.ttsRate.toFixed(1) + 'x';
    }
  }

  // ==========================================================================
  // Text-to-Speech (Web Speech API)
  // ==========================================================================
  function populateVoices() {
    const voiceSelect = document.getElementById('tts-voice');
    if (!voiceSelect || !('speechSynthesis' in window)) return;

    const voices = window.speechSynthesis.getVoices();
    voiceSelect.innerHTML = '';
    if (voices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Default browser voice';
      voiceSelect.appendChild(opt);
      return;
    }

    voices.forEach((voice) => {
      const opt = document.createElement('option');
      opt.value = voice.name;
      opt.textContent = `${voice.name} (${voice.lang})`;
      if (settings.ttsVoice && voice.name === settings.ttsVoice) {
        opt.selected = true;
      }
      voiceSelect.appendChild(opt);
    });
  }

  function clearSpeechHighlight() {
    if (!contentEl) return;
    contentEl.querySelectorAll('.tts-active-block').forEach((el) => el.classList.remove('tts-active-block'));
  }

  function stopSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    ttsSpeaking = false;
    ttsQueue = [];
    ttsIndex = 0;
    clearSpeechHighlight();
    const playBtn = document.getElementById('tts-play-btn');
    if (playBtn) playBtn.textContent = 'Play';
  }

  function speakNextBlock() {
    if (!ttsSpeaking || ttsIndex >= ttsQueue.length) {
      stopSpeech();
      return;
    }

    clearSpeechHighlight();
    const entry = ttsQueue[ttsIndex];
    if (entry.el) {
      entry.el.classList.add('tts-active-block');
      entry.el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const utterance = new SpeechSynthesisUtterance(entry.text);
    utterance.rate = settings.ttsRate || 1.0;

    if (settings.ttsVoice) {
      const match = window.speechSynthesis.getVoices().find((v) => v.name === settings.ttsVoice);
      if (match) utterance.voice = match;
    }

    utterance.onend = () => {
      if (!ttsSpeaking) return;
      ttsIndex += 1;
      speakNextBlock();
    };

    utterance.onerror = () => {
      stopSpeech();
    };

    window.speechSynthesis.speak(utterance);
  }

  function toggleSpeechPlay() {
    if (!('speechSynthesis' in window)) {
      alert('Text-to-Speech is not supported in this browser.');
      return;
    }

    const playBtn = document.getElementById('tts-play-btn');
    if (ttsSpeaking) {
      stopSpeech();
      return;
    }

    const nodes = Array.from(contentEl.querySelectorAll('p, h3, li'));
    ttsQueue = nodes
      .map((el) => ({ el, text: el.textContent.trim() }))
      .filter((item) => item.text.length > 0);

    if (ttsQueue.length === 0) return;

    window.speechSynthesis.cancel();
    ttsSpeaking = true;
    ttsIndex = 0;
    if (playBtn) playBtn.textContent = 'Pause / Stop';
    speakNextBlock();
  }

  // ==========================================================================
  // Library Rendering & Adding Custom Documents
  // ==========================================================================
  function saveAndOpenCustomDoc(title, rawText, sourceLabel) {
    const cleanTitle = (title || '').trim() || 'Untitled Study Material';
    const doc = {
      id: 'user-' + Date.now(),
      chapter: sourceLabel || 'Custom Material',
      title: cleanTitle,
      category: 'Personal',
      isCustom: true,
      pages: chunkPlainTextIntoPages(rawText)
    };
    userDocs.unshift(doc);
    saveUserDocs();
    openDocument(doc.id);
    window.ClarivoModal.close('add-material-modal');
  }

  function renderLibraryModal() {
    const listEl = document.getElementById('library-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    getAllDocs().forEach((doc) => {
      const row = document.createElement('div');
      row.className = 'library-item';

      const info = document.createElement('div');
      const title = document.createElement('p');
      title.className = 'library-item-title';
      title.textContent = doc.title || 'Untitled Notes';

      const meta = document.createElement('span');
      meta.className = 'library-item-meta';
      meta.textContent = `${doc.chapter} • ${doc.pages.length} page(s)`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary btn-sm';
      openBtn.textContent = currentDoc && currentDoc.id === doc.id ? 'Reading' : 'Open';
      openBtn.addEventListener('click', () => {
        openDocument(doc.id);
        window.ClarivoModal.close('library-modal');
      });
      actions.appendChild(openBtn);

      if (doc.isCustom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-outline btn-sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          userDocs = userDocs.filter((d) => d.id !== doc.id);
          saveUserDocs();
          if (currentDoc && currentDoc.id === doc.id) {
            openDocument(BUILTIN_DOCS[0].id);
          }
          renderLibraryModal();
        });
        actions.appendChild(delBtn);
      }

      row.appendChild(info);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  // ==========================================================================
  // File Processing (.TXT / .MD / .PDF) & Handwritten OCR
  // ==========================================================================
  async function handleFileUpload(file) {
    if (!file) return;
    const progressWrap = document.getElementById('file-progress-wrap');
    const progressLabel = document.getElementById('file-progress-label');
    const progressFill = document.getElementById('file-progress-fill');
    const fileStatus = document.getElementById('file-status');

    fileStatus.style.display = 'none';
    progressWrap.classList.add('visible');
    progressFill.style.width = '15%';

    const ext = file.name.split('.').pop().toLowerCase();
    const baseName = file.name.replace(/\.[^/.]+$/, '');

    try {
      if (ext === 'txt' || ext === 'md' || file.type === 'text/plain') {
        progressLabel.textContent = 'Reading text file...';
        const text = await file.text();
        progressFill.style.width = '100%';
        saveAndOpenCustomDoc(baseName, text, 'Uploaded Text');
        return;
      }

      if (ext === 'pdf' || file.type === 'application/pdf') {
        if (!window.pdfjsLib) {
          throw new Error('PDF reader library could not be loaded. Check your internet connection.');
        }

        progressLabel.textContent = 'Loading PDF pages...';
        const buffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
        let combinedText = '';

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          progressLabel.textContent = `Extracting page ${pageNum} of ${pdf.numPages}...`;
          progressFill.style.width = Math.round((pageNum / pdf.numPages) * 100) + '%';

          const page = await pdf.getPage(pageNum);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map((item) => item.str).join(' ').trim();
          if (pageText) {
            combinedText += pageText + '\n\n';
          }
        }

        if (combinedText.trim().length > 10) {
          saveAndOpenCustomDoc(baseName, combinedText, 'Uploaded PDF');
        } else {
          // Scanned PDF fallback: render first page to canvas and run OCR
          if (!window.Tesseract) {
            throw new Error('This PDF contains scanned images and no selectable text.');
          }
          progressLabel.textContent = 'Scanned PDF detected — running OCR on page 1...';
          const page1 = await pdf.getPage(1);
          const viewport = page1.getViewport({ scale: 1.8 });
          const canvas = document.getElementById('ocr-canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page1.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

          const result = await window.Tesseract.recognize(canvas, 'eng', {
            logger: (m) => {
              if (m.status === 'recognizing text') {
                progressFill.style.width = Math.round((m.progress || 0) * 100) + '%';
              }
            }
          });
          saveAndOpenCustomDoc(baseName, result.data.text || 'No text recognized.', 'Scanned PDF (OCR)');
        }
        return;
      }

      throw new Error('Unsupported file type. Please choose a .pdf or .txt file.');
    } catch (err) {
      progressWrap.classList.remove('visible');
      fileStatus.textContent = err.message || 'Could not process this file.';
      fileStatus.style.display = 'block';
    }
  }

  function preprocessImageForOCR(img, enhanceContrast) {
    const canvas = document.getElementById('ocr-canvas');
    const ctx = canvas.getContext('2d');
    const maxDim = 1800;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(img, 0, 0, width, height);

    if (enhanceContrast) {
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const contrast = 1.45;
      for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const boosted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }
      ctx.putImageData(imageData, 0, 0);
    }

    return canvas;
  }

  async function handleHandwrittenOCR(file) {
    if (!file) return;
    const previewRow = document.getElementById('ocr-preview-row');
    const thumb = document.getElementById('ocr-thumb');
    const statusText = document.getElementById('ocr-status-text');
    const progressFill = document.getElementById('ocr-progress-fill');
    const resultWrap = document.getElementById('ocr-result-wrap');
    const outputText = document.getElementById('ocr-output-text');
    const titleInput = document.getElementById('ocr-title');
    const enhanceCheck = document.getElementById('ocr-enhance-check');

    previewRow.style.display = 'flex';
    resultWrap.style.display = 'none';
    progressFill.style.width = '5%';
    statusText.textContent = 'Preparing handwritten note image...';

    const imageUrl = URL.createObjectURL(file);
    thumb.src = imageUrl;
    titleInput.value = file.name.replace(/\.[^/.]+$/, '') || 'Handwritten Notes';

    try {
      if (!window.Tesseract) {
        throw new Error('OCR engine failed to load. Check your internet connection.');
      }

      const img = new Image();
      img.src = imageUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = preprocessImageForOCR(img, enhanceCheck && enhanceCheck.checked);

      const result = await window.Tesseract.recognize(canvas, 'eng', {
        logger: (info) => {
          if (info.status === 'recognizing text') {
            const pct = Math.round((info.progress || 0) * 100);
            progressFill.style.width = pct + '%';
            statusText.textContent = `Recognizing handwriting (${pct}%)...`;
          } else if (info.status) {
            statusText.textContent = info.status + '...';
          }
        }
      });

      progressFill.style.width = '100%';
      statusText.textContent = 'OCR complete — review or edit below before opening.';
      outputText.value = (result.data && result.data.text ? result.data.text : '').trim() ||
        'No readable text detected. Try a clearer, well-lit photo of your notes.';
      resultWrap.style.display = 'block';
    } catch (err) {
      statusText.textContent = err.message || 'OCR processing failed.';
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  // ==========================================================================
  // Initialization & Event Wiring
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    if (!contentEl) return;

    // Determine initial document from URL ?doc=... or localStorage
    const params = new URLSearchParams(window.location.search);
    const paramDoc = params.get('doc');
    const savedDocId = (() => {
      try {
        return localStorage.getItem(ACTIVE_DOC_KEY);
      } catch (e) {
        return null;
      }
    })();

    openDocument(paramDoc || savedDocId || BUILTIN_DOCS[0].id);
    applySettingsToUI();

    // Inline editing & Clear Reader
    if (titleEl) {
      titleEl.addEventListener('input', syncEditsFromDOM);
      titleEl.addEventListener('paste', (e) => {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r?\n/g, ' ');
        insertPlainTextAtSelection(plain);
      });
    }

    if (contentEl) {
      contentEl.addEventListener('input', () => {
        if (ttsSpeaking) stopSpeech();
        syncEditsFromDOM();
      });
      contentEl.addEventListener('click', updateActiveFocusParagraph);
      contentEl.addEventListener('keyup', updateActiveFocusParagraph);
      contentEl.addEventListener('paste', (e) => {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
        insertPlainTextAtSelection(plain);
      });
    }

    const clearReaderBtn = document.getElementById('clear-reader-btn');
    if (clearReaderBtn) {
      clearReaderBtn.addEventListener('click', clearReaderWorkspace);
    }

    // Pagination
    prevPageBtn.addEventListener('click', () => {
      currentPageIdx -= 1;
      renderCurrentPage();
    });

    nextPageBtn.addEventListener('click', () => {
      currentPageIdx += 1;
      renderCurrentPage();
    });

    // Typography steppers
    document.getElementById('font-dec-btn').addEventListener('click', () => {
      settings.fontSize = Math.max(13, settings.fontSize - 2);
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('font-inc-btn').addEventListener('click', () => {
      settings.fontSize = Math.min(30, settings.fontSize + 2);
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('lh-dec-btn').addEventListener('click', () => {
      settings.lineHeight = Math.max(1.2, Number((settings.lineHeight - 0.15).toFixed(2)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('lh-inc-btn').addEventListener('click', () => {
      settings.lineHeight = Math.min(2.4, Number((settings.lineHeight + 0.15).toFixed(2)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('ls-dec-btn').addEventListener('click', () => {
      settings.letterSpacing = Math.max(-0.5, Number((settings.letterSpacing - 0.5).toFixed(1)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('ls-inc-btn').addEventListener('click', () => {
      settings.letterSpacing = Math.min(4.0, Number((settings.letterSpacing + 0.5).toFixed(1)));
      saveSettings();
      applySettingsToUI();
    });

    document.querySelectorAll('.font-choice-btn[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.fontFamily = btn.getAttribute('data-font');
        saveSettings();
        applySettingsToUI();
      });
    });

    // Accessibility switches
    const ttsSwitch = document.getElementById('tts-switch');
    const ttsPanel = document.getElementById('tts-panel');
    ttsSwitch.addEventListener('click', () => {
      ttsActive = !ttsActive;
      ttsSwitch.setAttribute('aria-checked', String(ttsActive));
      ttsSwitch.closest('.toggle-row').classList.toggle('is-on', ttsActive);
      ttsPanel.classList.toggle('open', ttsActive);
      if (!ttsActive) stopSpeech();
    });

    document.getElementById('tts-play-btn').addEventListener('click', toggleSpeechPlay);
    document.getElementById('tts-stop-btn').addEventListener('click', stopSpeech);

    document.getElementById('tts-rate').addEventListener('input', (e) => {
      settings.ttsRate = Number(e.target.value);
      document.getElementById('tts-rate-val').textContent = settings.ttsRate.toFixed(1) + 'x';
      saveSettings();
    });

    document.getElementById('tts-voice').addEventListener('change', (e) => {
      settings.ttsVoice = e.target.value;
      saveSettings();
    });

    if ('speechSynthesis' in window) {
      populateVoices();
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }

    document.getElementById('dark-switch').addEventListener('click', () => {
      window.ClarivoTheme.toggle();
    });

    document.getElementById('hc-switch').addEventListener('click', () => {
      settings.highContrast = !settings.highContrast;
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('focus-switch').addEventListener('click', () => {
      settings.focusMode = !settings.focusMode;
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('reset-settings-btn').addEventListener('click', () => {
      settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      applySettingsToUI();
      stopSpeech();
    });

    // Left menu & Topbar triggers
    const openAdd = () => window.ClarivoModal.open('add-material-modal');
    document.getElementById('open-add-modal-top').addEventListener('click', openAdd);
    document.getElementById('open-add-modal-side').addEventListener('click', openAdd);

    const openLib = () => {
      renderLibraryModal();
      window.ClarivoModal.open('library-modal');
    };
    document.getElementById('open-library-top').addEventListener('click', openLib);
    document.getElementById('open-library-side').addEventListener('click', openLib);

    document.getElementById('library-add-btn').addEventListener('click', () => {
      window.ClarivoModal.close('library-modal');
      openAdd();
    });

    const scrollToSettings = () => {
      const panel = document.getElementById('settings-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    document.getElementById('focus-settings-top').addEventListener('click', scrollToSettings);
    document.getElementById('focus-settings-side').addEventListener('click', scrollToSettings);

    // Add Material Modal Tabs
    document.querySelectorAll('.tab-btn[data-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.getAttribute('data-tab');
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b === tabBtn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
          panel.classList.toggle('active', panel.id === target);
        });
      });
    });

    // Paste text submission
    document.getElementById('paste-submit-btn').addEventListener('click', () => {
      const title = document.getElementById('paste-title').value;
      const body = document.getElementById('paste-body').value;
      if (!body.trim()) {
        alert('Please paste or type some text first.');
        return;
      }
      saveAndOpenCustomDoc(title || 'Pasted Study Notes', body, 'Pasted Text');
      document.getElementById('paste-title').value = '';
      document.getElementById('paste-body').value = '';
    });

    // Dropzone helper for PDF/TXT and OCR
    function setupDropzone(dropzoneId, inputId, handler) {
      const zone = document.getElementById(dropzoneId);
      const input = document.getElementById(inputId);

      zone.addEventListener('click', () => input.click());
      zone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          input.click();
        }
      });

      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      });

      zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));

      zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handler(e.dataTransfer.files[0]);
        }
      });

      input.addEventListener('change', () => {
        if (input.files && input.files[0]) {
          handler(input.files[0]);
          input.value = '';
        }
      });
    }

    setupDropzone('file-dropzone', 'doc-file-input', handleFileUpload);
    setupDropzone('ocr-dropzone', 'ocr-file-input', handleHandwrittenOCR);

    document.getElementById('ocr-open-btn').addEventListener('click', () => {
      const title = document.getElementById('ocr-title').value;
      const text = document.getElementById('ocr-output-text').value;
      if (!text.trim()) return;
      saveAndOpenCustomDoc(title || 'Handwritten Notes', text, 'Handwritten OCR');
    });
  });
})();
