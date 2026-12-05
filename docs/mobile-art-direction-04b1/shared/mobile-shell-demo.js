(() => {
  const SHELL_SELECTOR = '[data-app-shell]';

  function createController() {
    const shell = document.querySelector(SHELL_SELECTOR);
    const drawer = document.querySelector('[data-drawer]');
    const drawerBackdrop = document.querySelector('[data-drawer-backdrop]');
    const drawerOpenBtn = document.querySelector('[data-open-drawer]');
    const drawerCloseBtns = Array.from(document.querySelectorAll('[data-close-drawer]'));

    const filterSheet = document.querySelector('[data-filter-sheet]');
    const filterOpenBtns = Array.from(document.querySelectorAll('[data-open-filters]'));
    const filterCloseBtns = Array.from(document.querySelectorAll('[data-close-filters]'));
    const filterCheckboxes = Array.from(document.querySelectorAll('[data-filter-category]'));
    const filterClearBtn = document.querySelector('[data-filter-clear]');
    const filterApplyBtn = document.querySelector('[data-filter-apply]');
    const filterCountEls = Array.from(document.querySelectorAll('[data-filter-count]'));

    const searchInput = document.querySelector('[data-search-input]');
    const catButtons = Array.from(document.querySelectorAll('[data-cat-filter]'));
    const simCards = Array.from(document.querySelectorAll('[data-sim-card]'));
    const resultCountEl = document.querySelector('[data-result-count]');
    const emptyStateEl = document.querySelector('[data-empty-state]');
    const emptyResetBtn = document.querySelector('[data-reset-all]');

    const heroSlides = Array.from(document.querySelectorAll('[data-hero-slide]'));
    const heroDots = Array.from(document.querySelectorAll('[data-hero-dot]'));

    const previewDialog = document.querySelector('[data-preview-modal]');
    const previewBackdrop = document.querySelector('[data-preview-backdrop]');
    const previewCloseBtns = Array.from(document.querySelectorAll('[data-close-preview]'));
    const previewTitle = document.querySelector('[data-preview-title]');
    const previewCategory = document.querySelector('[data-preview-category]');
    const previewSummary = document.querySelector('[data-preview-summary]');
    const previewImage = document.querySelector('[data-preview-image]');
    const previewNote = document.querySelector('[data-preview-note]');

    let activeCategory = 'todos';
    let lastTrigger = null;

    function setBackgroundInert(locked) {
      if (shell) {
        if (locked) {
          shell.setAttribute('inert', '');
          shell.setAttribute('aria-hidden', 'true');
        } else {
          shell.removeAttribute('inert');
          shell.removeAttribute('aria-hidden');
        }
      }
      document.body.classList.toggle('cz-scroll-lock', locked);
    }

    function openLayer(layer, backdrop, triggerEl) {
      if (!layer) return;
      lastTrigger = triggerEl || document.activeElement;
      layer.hidden = false;
      layer.setAttribute('aria-hidden', 'false');
      if (backdrop) backdrop.hidden = false;
      if (layer === drawer && drawerOpenBtn) drawerOpenBtn.setAttribute('aria-expanded', 'true');
      setBackgroundInert(true);
      const firstFocusable = layer.querySelector('button, a, input, [tabindex]:not([tabindex="-1"])');
      if (firstFocusable) firstFocusable.focus();
    }

    function closeLayer(layer, backdrop, triggerOverride) {
      if (!layer || layer.hidden) return;
      layer.hidden = true;
      layer.setAttribute('aria-hidden', 'true');
      if (backdrop) backdrop.hidden = true;
      if (layer === drawer && drawerOpenBtn) drawerOpenBtn.setAttribute('aria-expanded', 'false');
      const anyOpen = [drawer, filterSheet, previewDialog].some((el) => el && !el.hidden);
      if (!anyOpen) setBackgroundInert(false);
      const restoreTarget = triggerOverride || lastTrigger;
      if (restoreTarget && typeof restoreTarget.focus === 'function') restoreTarget.focus();
    }

    function closeAll() {
      closeLayer(previewDialog, previewBackdrop);
      closeLayer(filterSheet, null);
      closeLayer(drawer, drawerBackdrop, drawerOpenBtn);
    }

    function computeFilteredCards() {
      const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
      const checkedCats = filterCheckboxes.filter((cb) => cb.checked).map((cb) => cb.value);

      return simCards.filter((card) => {
        const cat = card.dataset.category || '';
        const text = `${card.dataset.title || ''} ${card.dataset.subtitle || ''} ${cat}`.toLowerCase();
        const matchQuery = !query || text.includes(query);
        const matchStrip = activeCategory === 'todos' || cat === activeCategory;
        const matchSheet = checkedCats.length === 0 || checkedCats.includes(cat);
        return matchQuery && matchStrip && matchSheet;
      });
    }

    function applyFilters() {
      const visibleSet = new Set(computeFilteredCards());
      simCards.forEach((card) => {
        const isVisible = visibleSet.has(card);
        card.hidden = !isVisible;
      });

      const count = visibleSet.size;
      if (resultCountEl) {
        resultCountEl.textContent = count === 1 ? '1 modelo' : `${count} modelos`;
      }
      filterCountEls.forEach((el) => {
        el.textContent = String(count);
      });
      if (emptyStateEl) emptyStateEl.hidden = count > 0;
    }

    function syncCategoryButtons(cat) {
      activeCategory = cat;
      catButtons.forEach((btn) => {
        const isOn = btn.dataset.catFilter === cat;
        btn.classList.toggle('is-active', isOn);
        btn.setAttribute('aria-pressed', String(isOn));
      });
    }

    function setHeroSlide(index) {
      heroSlides.forEach((slide, idx) => {
        slide.hidden = idx !== index;
      });
      heroDots.forEach((dot, idx) => {
        const isOn = idx === index;
        dot.classList.toggle('is-on', isOn);
        dot.setAttribute('aria-pressed', String(isOn));
      });
    }

    if (drawerOpenBtn) {
      drawerOpenBtn.addEventListener('click', () => openLayer(drawer, drawerBackdrop, drawerOpenBtn));
    }
    drawerCloseBtns.forEach((btn) => {
      btn.addEventListener('click', () => closeLayer(drawer, drawerBackdrop, drawerOpenBtn));
    });
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', () => closeLayer(drawer, drawerBackdrop, drawerOpenBtn));
    }
    if (drawer) {
      drawer.querySelectorAll('a[data-nav-category]').forEach((link) => {
        link.addEventListener('click', () => {
          syncCategoryButtons(link.dataset.navCategory || 'todos');
          applyFilters();
          closeLayer(drawer, drawerBackdrop, drawerOpenBtn);
        });
      });
    }

    filterOpenBtns.forEach((btn) => {
      btn.addEventListener('click', () => openLayer(filterSheet, null, btn));
    });
    filterCloseBtns.forEach((btn) => {
      btn.addEventListener('click', () => closeLayer(filterSheet, null));
    });
    filterCheckboxes.forEach((cb) => {
      cb.addEventListener('change', applyFilters);
    });
    if (filterClearBtn) {
      filterClearBtn.addEventListener('click', () => {
        filterCheckboxes.forEach((cb) => {
          cb.checked = false;
        });
        syncCategoryButtons('todos');
        if (searchInput) searchInput.value = '';
        applyFilters();
      });
    }
    if (filterApplyBtn) {
      filterApplyBtn.addEventListener('click', () => {
        applyFilters();
        closeLayer(filterSheet, null);
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
    }

    catButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        syncCategoryButtons(btn.dataset.catFilter || 'todos');
        applyFilters();
      });
    });

    if (emptyResetBtn) {
      emptyResetBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        filterCheckboxes.forEach((cb) => {
          cb.checked = false;
        });
        syncCategoryButtons('todos');
        applyFilters();
      });
    }

    heroDots.forEach((dot, idx) => {
      dot.addEventListener('click', () => setHeroSlide(idx));
    });

    simCards.forEach((card) => {
      card.addEventListener('click', (event) => {
        event.preventDefault();
        if (previewTitle) previewTitle.textContent = card.dataset.title || '';
        if (previewCategory) previewCategory.textContent = card.dataset.subtitle || '';
        if (previewSummary) previewSummary.textContent = card.dataset.summary || '';
        if (previewNote) previewNote.textContent = card.dataset.rule || '';
        if (previewImage) {
          previewImage.src = card.dataset.image || '';
          previewImage.alt = card.dataset.alt || card.dataset.title || '';
        }
        openLayer(previewDialog, previewBackdrop, card);
      });
    });

    previewCloseBtns.forEach((btn) => {
      btn.addEventListener('click', () => closeLayer(previewDialog, previewBackdrop));
    });
    if (previewBackdrop) {
      previewBackdrop.addEventListener('click', () => closeLayer(previewDialog, previewBackdrop));
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (previewDialog && !previewDialog.hidden) {
          closeLayer(previewDialog, previewBackdrop);
        } else if (filterSheet && !filterSheet.hidden) {
          closeLayer(filterSheet, null);
        } else if (drawer && !drawer.hidden) {
          closeLayer(drawer, drawerBackdrop, drawerOpenBtn);
        }
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024 && drawer && !drawer.hidden) {
        closeAll();
      }
    });

    applyFilters();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createController);
  } else {
    createController();
  }
})();
