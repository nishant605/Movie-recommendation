import pickle
import pandas as pd
import numpy as np
import requests
from flask import Flask, render_template, request, jsonify
from flask.json.provider import DefaultJSONProvider
import random
import json


class NumpyJSONProvider(DefaultJSONProvider):
    """Custom JSON provider that handles numpy types."""
    def default(self, o):
        if isinstance(o, (np.integer,)):
            return int(o)
        if isinstance(o, (np.floating,)):
            return float(o)
        if isinstance(o, np.ndarray):
            return o.tolist()
        return super().default(o)


app = Flask(__name__)
app.json_provider_class = NumpyJSONProvider
app.json = NumpyJSONProvider(app)

# Load data
movies_df = pickle.load(open('movies.pkl', 'rb'))
similarity = pickle.load(open('dist.pkl', 'rb'))
movies_list = movies_df['title'].values.tolist()

TMDB_API_KEY = '9b6bae6d809a1e42cbe0fdfbc9c21bc5'
TMDB_BASE_URL = 'https://api.themoviedb.org/3'
TMDB_IMG_BASE = 'https://image.tmdb.org/t/p'


def fetch_movie_details(movie_id):
    """Fetch full movie details from TMDB API."""
    try:
        url = f'{TMDB_BASE_URL}/movie/{movie_id}?api_key={TMDB_API_KEY}&language=en-US&append_to_response=credits,videos'
        data = requests.get(url, timeout=5).json()
        poster = f"{TMDB_IMG_BASE}/w500{data.get('poster_path', '')}" if data.get('poster_path') else None
        backdrop = f"{TMDB_IMG_BASE}/w1280{data.get('backdrop_path', '')}" if data.get('backdrop_path') else None

        # Get director and top cast
        credits = data.get('credits', {})
        director = ''
        for crew in credits.get('crew', []):
            if crew.get('job') == 'Director':
                director = crew.get('name', '')
                break

        cast = []
        for member in credits.get('cast', [])[:6]:
            cast.append({
                'name': member.get('name', ''),
                'character': member.get('character', ''),
                'profile_path': f"{TMDB_IMG_BASE}/w185{member['profile_path']}" if member.get('profile_path') else None
            })

        # Get trailer
        trailer = None
        for video in data.get('videos', {}).get('results', []):
            if video.get('type') == 'Trailer' and video.get('site') == 'YouTube':
                trailer = video.get('key')
                break

        genres = [g['name'] for g in data.get('genres', [])]

        return {
            'id': int(movie_id),
            'title': data.get('title', ''),
            'overview': data.get('overview', ''),
            'poster': poster,
            'backdrop': backdrop,
            'rating': data.get('vote_average', 0),
            'vote_count': data.get('vote_count', 0),
            'release_date': data.get('release_date', ''),
            'runtime': data.get('runtime', 0),
            'genres': genres,
            'director': director,
            'cast': cast,
            'trailer': trailer,
            'tagline': data.get('tagline', ''),
            'budget': data.get('budget', 0),
            'revenue': data.get('revenue', 0),
            'status': data.get('status', ''),
            'original_language': data.get('original_language', ''),
        }
    except Exception as e:
        print(f"Error fetching movie {movie_id}: {e}")
        return None


def fetch_poster(movie_id):
    """Fetch just the poster for a movie."""
    try:
        url = f'{TMDB_BASE_URL}/movie/{movie_id}?api_key={TMDB_API_KEY}&language=en-US'
        data = requests.get(url, timeout=5).json()
        poster_path = data.get('poster_path', '')
        rating = data.get('vote_average', 0)
        year = data.get('release_date', '')[:4]
        genres = [g['name'] for g in data.get('genres', [])]
        overview = data.get('overview', '')[:150]
        return {
            'poster': f"{TMDB_IMG_BASE}/w500{poster_path}" if poster_path else None,
            'rating': rating,
            'year': year,
            'genres': genres,
            'overview': overview
        }
    except:
        return {'poster': None, 'rating': 0, 'year': '', 'genres': [], 'overview': ''}


def get_recommendations(movie, count=12):
    """Get movie recommendations."""
    try:
        index = movies_df[movies_df['title'] == movie].index[0]
    except IndexError:
        return []

    distances = sorted(
        list(enumerate(similarity[index])),
        reverse=True,
        key=lambda x: x[1]
    )

    results = []
    for i in distances[1:count + 1]:
        movie_id = int(movies_df.iloc[i[0]].movie_id)
        title = str(movies_df.iloc[i[0]].title)
        info = fetch_poster(movie_id)
        results.append({
            'movie_id': movie_id,
            'title': title,
            **info
        })
    return results


@app.route('/')
def home():
    return render_template('index.html')


@app.route('/api/search', methods=['GET'])
def search():
    """Autocomplete search endpoint."""
    query = request.args.get('q', '').lower().strip()
    if len(query) < 2:
        return jsonify([])

    matches = [
        title for title in movies_list
        if query in title.lower()
    ][:15]
    return jsonify(matches)


@app.route('/api/recommend', methods=['POST'])
def recommend():
    """Get movie recommendations."""
    data = request.get_json()
    movie = data.get('movie', '')
    count = data.get('count', 12)

    if not movie:
        return jsonify({'error': 'No movie provided'}), 400

    results = get_recommendations(movie, count)
    return jsonify(results)


@app.route('/api/movie/<int:movie_id>', methods=['GET'])
def movie_details(movie_id):
    """Get detailed movie information."""
    details = fetch_movie_details(movie_id)
    if details:
        return jsonify(details)
    return jsonify({'error': 'Movie not found'}), 404


@app.route('/api/trending', methods=['GET'])
def trending():
    """Get trending/popular movies from our database."""
    # Pick random movies to show as "trending" from our database
    sample_indices = random.sample(range(len(movies_df)), min(20, len(movies_df)))
    results = []
    for idx in sample_indices:
        movie_id = int(movies_df.iloc[idx].movie_id)
        title = str(movies_df.iloc[idx].title)
        info = fetch_poster(movie_id)
        if info.get('poster'):
            results.append({
                'movie_id': movie_id,
                'title': title,
                **info
            })
        if len(results) >= 10:
            break
    return jsonify(results)


@app.route('/api/random', methods=['GET'])
def random_movies():
    """Get random movies for the hero/featured section."""
    sample_indices = random.sample(range(len(movies_df)), min(8, len(movies_df)))
    results = []
    for idx in sample_indices:
        movie_id = int(movies_df.iloc[idx].movie_id)
        title = str(movies_df.iloc[idx].title)
        details = fetch_movie_details(movie_id)
        if details and details.get('backdrop') and details.get('overview'):
            results.append(details)
        if len(results) >= 3:
            break
    return jsonify(results)


if __name__ == '__main__':
    app.run(debug=True, port=5000)
