/* ==========================================================================
   Clarivo — Shared UI Script
   Handles theme switching, mobile navigation, modals, homepage demo, & Explore filter
   ========================================================================== */

(function () {
  const THEME_KEY = 'clarivo_theme';

  function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    try {
      localStorage.setItem(THEME_KEY, normalized);
    } catch (e) {}

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(normalized === 'dark'));
    });

    const darkSwitch = document.getElementById('dark-switch');
    if (darkSwitch) {
      darkSwitch.setAttribute('aria-checked', String(normalized === 'dark'));
      const row = darkSwitch.closest('.toggle-row');
      if (row) row.classList.toggle('is-on', normalized === 'dark');
    }

    window.dispatchEvent(new CustomEvent('clarivo:themechange', { detail: { theme: normalized } }));
  }

  function toggleTheme() {
    applyTheme(getCurrentTheme() === 'dark' ? 'light' : 'dark');
  }

  // Expose helper for reader.js
  window.ClarivoTheme = {
    get: getCurrentTheme,
    set: applyTheme,
    toggle: toggleTheme
  };

  // Modal helpers
  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('open');
    const firstFocusable = modal.querySelector('button, input, textarea, a, [tabindex="0"]');
    if (firstFocusable) firstFocusable.focus();
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('open');
  }

  window.ClarivoModal = { open: openModal, close: closeModal };

  document.addEventListener('DOMContentLoaded', () => {
    // Sync initial theme ARIA states
    applyTheme(getCurrentTheme());

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', toggleTheme);
    });

    // Mobile navigation toggle
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mainNav = document.getElementById('main-nav');
    if (mobileBtn && mainNav) {
      const closeMobileNav = () => {
        mainNav.classList.remove('open');
        mobileBtn.setAttribute('aria-expanded', 'false');
      };

      mobileBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        const isOpen = mainNav.classList.toggle('open');
        mobileBtn.setAttribute('aria-expanded', String(isOpen));
      });

      mainNav.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', closeMobileNav);
      });

      document.addEventListener('click', (event) => {
        if (mainNav.classList.contains('open') && !mainNav.contains(event.target) && !mobileBtn.contains(event.target)) {
          closeMobileNav();
        }
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && mainNav.classList.contains('open')) {
          closeMobileNav();
          mobileBtn.focus();
        }
      });
    }

    // Modal close buttons & backdrop click / Escape key
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) {
          backdrop.classList.remove('open');
        }
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
      }
    });

    // Homepage preview card sample TTS button
    const previewSpeakBtn = document.getElementById('preview-speak-btn');
    if (previewSpeakBtn && 'speechSynthesis' in window) {
      previewSpeakBtn.addEventListener('click', () => {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          'Read. Listen. Learn. Clarivo adapts study material to match your reading comfort.'
        );
        utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
      });
    }

    // Explore page search & category filtering
    const searchForm = document.getElementById('explore-search-form');
    const searchInput = document.getElementById('explore-search-input');
    const categoryCards = document.querySelectorAll('.category-card[data-category]');
    const resetCategoryBtn = document.getElementById('reset-category-btn');
    const resourceCards = document.querySelectorAll('#explore-resources-grid .resource-card');
    const exploreEmpty = document.getElementById('explore-empty');

    if (resourceCards.length > 0) {
      let activeCategory = '';

      function filterExplore() {
        const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
        let visibleCount = 0;

        resourceCards.forEach((card) => {
          const title = (card.getAttribute('data-title') || '').toLowerCase();
          const category = card.getAttribute('data-category') || '';
          const matchesQuery = !query || title.includes(query) || category.toLowerCase().includes(query);
          const matchesCat = !activeCategory || category === activeCategory;
          const show = matchesQuery && matchesCat;

          card.style.display = show ? 'flex' : 'none';
          if (show) visibleCount += 1;
        });

        if (exploreEmpty) {
          exploreEmpty.style.display = visibleCount === 0 ? 'block' : 'none';
        }
        if (resetCategoryBtn) {
          resetCategoryBtn.style.display = activeCategory ? 'inline-block' : 'none';
        }
      }

      if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
          e.preventDefault();
          filterExplore();
        });
      }

      if (searchInput) {
        searchInput.addEventListener('input', filterExplore);
      }

      categoryCards.forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.getAttribute('data-category');
          activeCategory = activeCategory === cat ? '' : cat;
          categoryCards.forEach((c) => c.classList.toggle('active', c.getAttribute('data-category') === activeCategory));
          filterExplore();
        });
      });

      if (resetCategoryBtn) {
        resetCategoryBtn.addEventListener('click', () => {
          activeCategory = '';
          categoryCards.forEach((c) => c.classList.remove('active'));
          filterExplore();
        });
      }
    }
  });
})();
