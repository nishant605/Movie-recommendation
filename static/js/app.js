/* ============================================
   CineMatch — App Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
    // === State ===
    let watchlist = JSON.parse(localStorage.getItem('cinematch_watchlist') || '[]');
    let currentRecommendations = [];
    let selectedMovie = '';
    let carouselOffset = 0;
    let suggestionIndex = -1;

    // === DOM References ===
    const searchInput = document.getElementById('search-input');
    const searchBtn = document.getElementById('search-btn');
    const searchSuggestions = document.getElementById('search-suggestions');
    const trendingTrack = document.getElementById('trending-track');
    const resultsGrid = document.getElementById('results-grid');
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');
    const recHeader = document.getElementById('rec-header');
    const recTitleText = document.getElementById('rec-title-text');
    const recSubtitle = document.getElementById('rec-subtitle');
    const genreFilter = document.getElementById('genre-filter');
    const modalOverlay = document.getElementById('modal-overlay');
    const navbar = document.getElementById('navbar');
    const watchlistToggle = document.getElementById('watchlist-toggle');
    const watchlistCount = document.getElementById('watchlist-count');
    const watchlistOverlay = document.getElementById('watchlist-overlay');
    const watchlistSidebar = document.getElementById('watchlist-sidebar');
    const watchlistClose = document.getElementById('watchlist-close');
    const watchlistBody = document.getElementById('watchlist-body');
    const watchlistItems = document.getElementById('watchlist-items');
    const watchlistEmpty = document.getElementById('watchlist-empty');
    const watchlistFooter = document.getElementById('watchlist-footer');
    const clearWatchlistBtn = document.getElementById('clear-watchlist');
    const heroBackdrop = document.getElementById('hero-backdrop');
    const toastContainer = document.getElementById('toast-container');

    // === Initialize ===
    init();

    function init() {
        updateWatchlistUI();
        loadTrending();
        loadHeroBackdrop();
        setupEventListeners();
    }


    // ========================================
    // EVENT LISTENERS
    // ========================================
    function setupEventListeners() {
        // Search input
        let searchTimeout;
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            const query = searchInput.value.trim();
            if (query.length >= 2) {
                searchTimeout = setTimeout(() => fetchSuggestions(query), 200);
            } else {
                closeSuggestions();
                searchBtn.classList.remove('active');
                searchBtn.disabled = true;
                selectedMovie = '';
            }
        });

        searchInput.addEventListener('keydown', (e) => {
            const items = document.querySelectorAll('.suggestion-item');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                suggestionIndex = Math.min(suggestionIndex + 1, items.length - 1);
                updateSuggestionHighlight(items);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                suggestionIndex = Math.max(suggestionIndex - 1, 0);
                updateSuggestionHighlight(items);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (suggestionIndex >= 0 && items[suggestionIndex]) {
                    selectMovie(items[suggestionIndex].dataset.movie);
                } else if (selectedMovie) {
                    getRecommendations(selectedMovie);
                }
            } else if (e.key === 'Escape') {
                closeSuggestions();
            }
        });

        // Search button
        searchBtn.addEventListener('click', () => {
            if (selectedMovie) {
                getRecommendations(selectedMovie);
            }
        });

        // Close suggestions on outside click
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-container')) {
                closeSuggestions();
            }
        });

        // Quick tags
        document.querySelectorAll('.quick-tag').forEach(tag => {
            tag.addEventListener('click', () => {
                const movie = tag.dataset.movie;
                selectMovie(movie);
                getRecommendations(movie);
            });
        });

        // Navbar scroll
        window.addEventListener('scroll', () => {
            navbar.classList.toggle('scrolled', window.scrollY > 50);
            // Update active nav link
            const sections = ['hero', 'trending', 'recommend'];
            for (const id of sections.reverse()) {
                const section = document.getElementById(id);
                if (section && window.scrollY >= section.offsetTop - 200) {
                    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
                    const link = document.querySelector(`.nav-link[data-section="${id}"]`);
                    if (link) link.classList.add('active');
                    break;
                }
            }
        });

        // Carousel controls
        document.getElementById('trending-prev').addEventListener('click', () => scrollCarousel(-1));
        document.getElementById('trending-next').addEventListener('click', () => scrollCarousel(1));

        // Refresh trending
        document.getElementById('refresh-trending').addEventListener('click', loadTrending);

        // Modal close
        document.getElementById('modal-close').addEventListener('click', closeModal);
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) closeModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeModal();
        });

        // Watchlist sidebar
        watchlistToggle.addEventListener('click', openWatchlist);
        watchlistClose.addEventListener('click', closeWatchlist);
        watchlistOverlay.addEventListener('click', closeWatchlist);
        clearWatchlistBtn.addEventListener('click', () => {
            watchlist = [];
            saveWatchlist();
            updateWatchlistUI();
            showToast('Watchlist cleared', 'warning');
        });

        // Find similar from modal
        document.getElementById('modal-similar-btn').addEventListener('click', () => {
            const title = document.getElementById('modal-title').textContent;
            closeModal();
            selectMovie(title);
            getRecommendations(title);
        });

        // Modal watchlist button
        document.getElementById('modal-watchlist-btn').addEventListener('click', function () {
            const movieId = parseInt(this.dataset.movieId);
            toggleWatchlistFromModal(movieId);
        });
    }


    // ========================================
    // SEARCH & SUGGESTIONS
    // ========================================
    async function fetchSuggestions(query) {
        try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
            const movies = await res.json();
            showSuggestions(movies, query);
        } catch (err) {
            console.error('Search error:', err);
        }
    }

    function showSuggestions(movies, query) {
        if (movies.length === 0) {
            searchSuggestions.innerHTML = `
                <div class="suggestion-item" style="cursor:default; color: var(--text-muted);">
                    <i class="fas fa-search"></i>
                    No movies found
                </div>`;
            searchSuggestions.classList.add('open');
            return;
        }

        suggestionIndex = -1;
        const regex = new RegExp(`(${escapeRegex(query)})`, 'gi');
        searchSuggestions.innerHTML = movies.map(movie => {
            const highlighted = movie.replace(regex, '<span class="highlight">$1</span>');
            return `<div class="suggestion-item" data-movie="${escapeHtml(movie)}">
                        <i class="fas fa-film"></i>
                        <span>${highlighted}</span>
                    </div>`;
        }).join('');

        // Attach click handlers
        searchSuggestions.querySelectorAll('.suggestion-item[data-movie]').forEach(item => {
            item.addEventListener('click', () => {
                selectMovie(item.dataset.movie);
                getRecommendations(item.dataset.movie);
            });
        });

        searchSuggestions.classList.add('open');
    }

    function closeSuggestions() {
        searchSuggestions.classList.remove('open');
        suggestionIndex = -1;
    }

    function updateSuggestionHighlight(items) {
        items.forEach((item, i) => {
            item.classList.toggle('active', i === suggestionIndex);
        });
        if (items[suggestionIndex]) {
            const movie = items[suggestionIndex].dataset.movie;
            if (movie) {
                searchInput.value = movie;
                selectedMovie = movie;
                searchBtn.classList.add('active');
                searchBtn.disabled = false;
            }
        }
    }

    function selectMovie(movie) {
        selectedMovie = movie;
        searchInput.value = movie;
        searchBtn.classList.add('active');
        searchBtn.disabled = false;
        closeSuggestions();
    }


    // ========================================
    // RECOMMENDATIONS
    // ========================================
    async function getRecommendations(movie) {
        // Show loading
        loadingState.style.display = 'flex';
        emptyState.style.display = 'none';
        resultsGrid.innerHTML = '';
        recHeader.style.display = 'none';

        // Scroll to recommendations
        document.getElementById('recommend').scrollIntoView({ behavior: 'smooth', block: 'start' });

        try {
            const res = await fetch('/api/recommend', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ movie, count: 12 })
            });
            const movies = await res.json();

            loadingState.style.display = 'none';

            if (movies.length === 0) {
                emptyState.style.display = 'block';
                emptyState.innerHTML = `
                    <div class="empty-illustration"><i class="fas fa-face-sad-tear"></i></div>
                    <h3>No recommendations found</h3>
                    <p>Try searching for a different movie</p>`;
                return;
            }

            currentRecommendations = movies;

            // Update header
            recTitleText.textContent = `Because you liked "${movie}"`;
            recSubtitle.textContent = `${movies.length} similar movies found`;
            recHeader.style.display = 'flex';

            // Build genre filter
            buildGenreFilter(movies);

            // Render cards
            renderResultCards(movies);

        } catch (err) {
            console.error('Recommendation error:', err);
            loadingState.style.display = 'none';
            emptyState.style.display = 'block';
            emptyState.innerHTML = `
                <div class="empty-illustration"><i class="fas fa-exclamation-triangle"></i></div>
                <h3>Something went wrong</h3>
                <p>Please try again later</p>`;
        }
    }

    function buildGenreFilter(movies) {
        const allGenres = new Set();
        movies.forEach(m => (m.genres || []).forEach(g => allGenres.add(g)));

        genreFilter.innerHTML = '<button class="genre-chip active" data-genre="all">All</button>';
        allGenres.forEach(genre => {
            genreFilter.innerHTML += `<button class="genre-chip" data-genre="${genre}">${genre}</button>`;
        });

        // Genre filter click
        genreFilter.querySelectorAll('.genre-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                genreFilter.querySelectorAll('.genre-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const genre = chip.dataset.genre;
                filterByGenre(genre);
            });
        });
    }

    function filterByGenre(genre) {
        const filtered = genre === 'all'
            ? currentRecommendations
            : currentRecommendations.filter(m => (m.genres || []).includes(genre));
        renderResultCards(filtered);
    }

    function renderResultCards(movies) {
        resultsGrid.innerHTML = movies.map(movie => createMovieCardHTML(movie)).join('');
        attachCardListeners(resultsGrid);
    }


    // ========================================
    // TRENDING
    // ========================================
    async function loadTrending() {
        trendingTrack.innerHTML = Array(6).fill('').map(() => `
            <div class="movie-card skeleton-card" style="min-width:220px;max-width:220px;">
                <div class="card-poster" style="background:var(--bg-card);aspect-ratio:2/3;"></div>
                <div class="card-info">
                    <div style="height:14px;width:80%;background:var(--bg-card-hover);border-radius:4px;margin-bottom:8px;"></div>
                    <div style="height:10px;width:50%;background:var(--bg-card-hover);border-radius:4px;"></div>
                </div>
            </div>`).join('');

        try {
            const res = await fetch('/api/trending');
            const movies = await res.json();
            trendingTrack.innerHTML = movies.map(movie => createMovieCardHTML(movie)).join('');
            attachCardListeners(trendingTrack);
            carouselOffset = 0;
        } catch (err) {
            console.error('Trending error:', err);
        }
    }


    // ========================================
    // HERO BACKDROP
    // ========================================
    async function loadHeroBackdrop() {
        try {
            const res = await fetch('/api/random');
            const movies = await res.json();
            if (movies.length > 0 && movies[0].backdrop) {
                heroBackdrop.style.backgroundImage = `url(${movies[0].backdrop})`;
                heroBackdrop.classList.add('active');

                // Rotate backdrops
                let idx = 0;
                setInterval(() => {
                    idx = (idx + 1) % movies.length;
                    if (movies[idx].backdrop) {
                        heroBackdrop.style.backgroundImage = `url(${movies[idx].backdrop})`;
                    }
                }, 8000);
            }
        } catch (err) {
            console.error('Hero backdrop error:', err);
        }
    }


    // ========================================
    // CAROUSEL
    // ========================================
    function scrollCarousel(direction) {
        const cardWidth = 240; // card width + gap
        const visibleCards = Math.floor(trendingTrack.parentElement.clientWidth / cardWidth);
        const totalCards = trendingTrack.children.length;
        const maxOffset = Math.max(0, totalCards - visibleCards);

        carouselOffset = Math.max(0, Math.min(carouselOffset + direction * 3, maxOffset));
        trendingTrack.style.transform = `translateX(-${carouselOffset * cardWidth}px)`;
    }


    // ========================================
    // MOVIE MODAL
    // ========================================
    async function openModal(movieId) {
        modalOverlay.classList.add('active');
        document.body.style.overflow = 'hidden';

        // Reset
        document.getElementById('modal-poster').src = '';
        document.getElementById('modal-title').textContent = 'Loading...';
        document.getElementById('modal-overview').textContent = '';
        document.getElementById('modal-genres').innerHTML = '';
        document.getElementById('modal-cast').innerHTML = '';
        document.getElementById('modal-trailer-btn').style.display = 'none';

        try {
            const res = await fetch(`/api/movie/${movieId}`);
            const movie = await res.json();
            populateModal(movie);
        } catch (err) {
            console.error('Modal error:', err);
            document.getElementById('modal-title').textContent = 'Error loading movie';
        }
    }

    function populateModal(movie) {
        // Backdrop
        const backdrop = document.getElementById('modal-backdrop');
        if (movie.backdrop) {
            backdrop.style.backgroundImage = `url(${movie.backdrop})`;
        }

        // Poster
        const poster = document.getElementById('modal-poster');
        poster.src = movie.poster || '';
        poster.alt = movie.title;

        // Rating
        document.getElementById('modal-rating').textContent = movie.rating ? movie.rating.toFixed(1) : 'N/A';

        // Genres
        document.getElementById('modal-genres').innerHTML = (movie.genres || []).map(g =>
            `<span class="modal-genre-tag">${g}</span>`
        ).join('');

        // Title & tagline
        document.getElementById('modal-title').textContent = movie.title;
        document.getElementById('modal-tagline').textContent = movie.tagline || '';

        // Meta
        document.getElementById('modal-year').innerHTML = `<i class="fas fa-calendar"></i> ${movie.release_date ? movie.release_date.substring(0, 4) : '—'}`;
        document.getElementById('modal-runtime').innerHTML = `<i class="fas fa-clock"></i> ${movie.runtime ? movie.runtime + ' min' : '—'}`;
        document.getElementById('modal-language').innerHTML = `<i class="fas fa-globe"></i> ${(movie.original_language || '').toUpperCase()}`;

        // Overview
        document.getElementById('modal-overview').textContent = movie.overview || 'No overview available.';

        // Details grid
        document.getElementById('modal-director').textContent = movie.director || '—';
        document.getElementById('modal-budget').textContent = movie.budget ? '$' + formatNumber(movie.budget) : '—';
        document.getElementById('modal-revenue').textContent = movie.revenue ? '$' + formatNumber(movie.revenue) : '—';
        document.getElementById('modal-status').textContent = movie.status || '—';

        // Cast
        const castSection = document.getElementById('modal-cast-section');
        const castGrid = document.getElementById('modal-cast');
        if (movie.cast && movie.cast.length > 0) {
            castSection.style.display = 'block';
            castGrid.innerHTML = movie.cast.map(c => `
                <div class="cast-item">
                    <img class="cast-avatar" src="${c.profile_path || 'https://via.placeholder.com/64x64/1a1a2e/666?text=?'}" alt="${c.name}" onerror="this.src='https://via.placeholder.com/64x64/1a1a2e/666?text=?'">
                    <div class="cast-name">${c.name}</div>
                    <div class="cast-character">${c.character}</div>
                </div>
            `).join('');
        } else {
            castSection.style.display = 'none';
        }

        // Trailer
        const trailerBtn = document.getElementById('modal-trailer-btn');
        if (movie.trailer) {
            trailerBtn.href = `https://www.youtube.com/watch?v=${movie.trailer}`;
            trailerBtn.style.display = 'inline-flex';
        } else {
            trailerBtn.style.display = 'none';
        }

        // Watchlist button
        const watchBtn = document.getElementById('modal-watchlist-btn');
        watchBtn.dataset.movieId = movie.id;
        const isInWatchlist = watchlist.some(w => w.movie_id === movie.id);
        if (isInWatchlist) {
            watchBtn.innerHTML = '<i class="fas fa-bookmark"></i><span>In Watchlist</span>';
            watchBtn.classList.add('watchlisted');
        } else {
            watchBtn.innerHTML = '<i class="far fa-bookmark"></i><span>Add to Watchlist</span>';
            watchBtn.classList.remove('watchlisted');
        }

        // Store movie data for watchlist
        watchBtn.dataset.movieTitle = movie.title;
        watchBtn.dataset.moviePoster = movie.poster || '';
        watchBtn.dataset.movieYear = movie.release_date ? movie.release_date.substring(0, 4) : '';
        watchBtn.dataset.movieRating = movie.rating || 0;
    }

    function closeModal() {
        modalOverlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    function toggleWatchlistFromModal(movieId) {
        const btn = document.getElementById('modal-watchlist-btn');
        const isInWatchlist = watchlist.some(w => w.movie_id === movieId);

        if (isInWatchlist) {
            watchlist = watchlist.filter(w => w.movie_id !== movieId);
            btn.innerHTML = '<i class="far fa-bookmark"></i><span>Add to Watchlist</span>';
            btn.classList.remove('watchlisted');
            showToast('Removed from watchlist', 'warning');
        } else {
            watchlist.push({
                movie_id: movieId,
                title: btn.dataset.movieTitle,
                poster: btn.dataset.moviePoster,
                year: btn.dataset.movieYear,
                rating: parseFloat(btn.dataset.movieRating) || 0
            });
            btn.innerHTML = '<i class="fas fa-bookmark"></i><span>In Watchlist</span>';
            btn.classList.add('watchlisted');
            showToast('Added to watchlist!', 'success');
        }

        saveWatchlist();
        updateWatchlistUI();
        // Update card bookmark icons
        updateBookmarkIcons();
    }


    // ========================================
    // WATCHLIST
    // ========================================
    function openWatchlist() {
        watchlistOverlay.classList.add('active');
        watchlistSidebar.classList.add('active');
        document.body.style.overflow = 'hidden';
        renderWatchlistItems();
    }

    function closeWatchlist() {
        watchlistOverlay.classList.remove('active');
        watchlistSidebar.classList.remove('active');
        document.body.style.overflow = '';
    }

    function saveWatchlist() {
        localStorage.setItem('cinematch_watchlist', JSON.stringify(watchlist));
    }

    function updateWatchlistUI() {
        const count = watchlist.length;
        watchlistCount.textContent = count;
        watchlistCount.classList.toggle('visible', count > 0);
        watchlistFooter.style.display = count > 0 ? 'flex' : 'none';
    }

    function renderWatchlistItems() {
        if (watchlist.length === 0) {
            watchlistEmpty.style.display = 'block';
            watchlistItems.innerHTML = '';
            return;
        }

        watchlistEmpty.style.display = 'none';
        watchlistItems.innerHTML = watchlist.map(movie => `
            <div class="watchlist-item" data-movie-id="${movie.movie_id}">
                <img class="watchlist-item-poster" src="${movie.poster}" alt="${movie.title}" onerror="this.style.display='none'">
                <div class="watchlist-item-info">
                    <div class="watchlist-item-title">${movie.title}</div>
                    <div class="watchlist-item-meta">${movie.year} · ⭐ ${movie.rating ? movie.rating.toFixed(1) : 'N/A'}</div>
                </div>
                <button class="watchlist-item-remove" data-movie-id="${movie.movie_id}" title="Remove">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `).join('');

        // Click to open modal
        watchlistItems.querySelectorAll('.watchlist-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (e.target.closest('.watchlist-item-remove')) return;
                const id = parseInt(item.dataset.movieId);
                closeWatchlist();
                openModal(id);
            });
        });

        // Remove buttons
        watchlistItems.querySelectorAll('.watchlist-item-remove').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.movieId);
                watchlist = watchlist.filter(w => w.movie_id !== id);
                saveWatchlist();
                updateWatchlistUI();
                renderWatchlistItems();
                updateBookmarkIcons();
                showToast('Removed from watchlist', 'warning');
            });
        });
    }

    function updateBookmarkIcons() {
        document.querySelectorAll('.card-bookmark').forEach(btn => {
            const movieId = parseInt(btn.dataset.movieId);
            const isInList = watchlist.some(w => w.movie_id === movieId);
            btn.classList.toggle('saved', isInList);
            btn.innerHTML = isInList ? '<i class="fas fa-bookmark"></i>' : '<i class="far fa-bookmark"></i>';
        });
    }


    // ========================================
    // CARD CREATION & LISTENERS
    // ========================================
    function createMovieCardHTML(movie) {
        const isInWatchlist = watchlist.some(w => w.movie_id === movie.movie_id);
        const genreTags = (movie.genres || []).slice(0, 2).map(g =>
            `<span class="card-genre-tag">${g}</span>`
        ).join('');

        const posterUrl = movie.poster || '';
        const posterImg = posterUrl
            ? `<img src="${posterUrl}" alt="${escapeHtml(movie.title)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div class="card-no-image" style="display:none;align-items:center;justify-content:center;height:100%;width:100%;position:absolute;top:0;left:0;color:var(--text-muted);font-size:0.85rem;background:var(--bg-secondary);">No Image</div>`
            : `<div class="card-no-image" style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);font-size:0.85rem;background:var(--bg-secondary);">No Image</div>`;

        return `
        <div class="movie-card" data-movie-id="${movie.movie_id}" data-title="${escapeHtml(movie.title)}">
            <div class="card-poster">
                ${posterImg}
                <div class="card-overlay">
                    <span class="card-overlay-text">${escapeHtml(movie.overview || '')}</span>
                </div>
                <div class="card-rating">
                    <i class="fas fa-star"></i>
                    ${movie.rating ? movie.rating.toFixed(1) : 'N/A'}
                </div>
                <button class="card-bookmark ${isInWatchlist ? 'saved' : ''}" data-movie-id="${movie.movie_id}" data-title="${escapeHtml(movie.title)}" data-poster="${posterUrl}" data-year="${movie.year || ''}" data-rating="${movie.rating || 0}">
                    <i class="${isInWatchlist ? 'fas' : 'far'} fa-bookmark"></i>
                </button>
            </div>
            <div class="card-info">
                <div class="card-title" title="${escapeHtml(movie.title)}">${escapeHtml(movie.title)}</div>
                <div class="card-meta">
                    ${movie.year ? `<span>${movie.year}</span>` : ''}
                </div>
                ${genreTags ? `<div class="card-genre">${genreTags}</div>` : ''}
            </div>
        </div>`;
    }

    function attachCardListeners(container) {
        // Card click → open modal
        container.querySelectorAll('.movie-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('.card-bookmark')) return;
                const movieId = parseInt(card.dataset.movieId);
                if (movieId) openModal(movieId);
            });
        });

        // Bookmark toggle
        container.querySelectorAll('.card-bookmark').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const movieId = parseInt(btn.dataset.movieId);
                const isInWatchlist = watchlist.some(w => w.movie_id === movieId);

                if (isInWatchlist) {
                    watchlist = watchlist.filter(w => w.movie_id !== movieId);
                    btn.classList.remove('saved');
                    btn.innerHTML = '<i class="far fa-bookmark"></i>';
                    showToast('Removed from watchlist', 'warning');
                } else {
                    watchlist.push({
                        movie_id: movieId,
                        title: btn.dataset.title,
                        poster: btn.dataset.poster,
                        year: btn.dataset.year,
                        rating: parseFloat(btn.dataset.rating) || 0
                    });
                    btn.classList.add('saved');
                    btn.innerHTML = '<i class="fas fa-bookmark"></i>';
                    showToast('Added to watchlist!', 'success');
                }

                saveWatchlist();
                updateWatchlistUI();
            });
        });
    }


    // ========================================
    // TOAST NOTIFICATIONS
    // ========================================
    function showToast(message, type = 'info') {
        const icons = {
            success: 'fa-check-circle',
            warning: 'fa-exclamation-circle',
            error: 'fa-times-circle',
            info: 'fa-info-circle'
        };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `<i class="fas ${icons[type]}"></i><span>${message}</span>`;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, 2500);
    }


    // ========================================
    // UTILITIES
    // ========================================
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function formatNumber(num) {
        if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B';
        if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
        if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
        return num.toString();
    }
});
