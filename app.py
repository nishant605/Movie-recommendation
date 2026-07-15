import streamlit as st
import pickle
import pandas as pd
import requests

new = pickle.load(open('movies.pkl','rb'))
movies_list = new['title'].values
similarity = pickle.load(open('dist.pkl','rb'))

def fetch_postor(m_id):
    url = 'https://api.themoviedb.org/3/movie/{}?api_key=9b6bae6d809a1e42cbe0fdfbc9c21bc5&language=en-US'.format(m_id)
    data = requests.get(url)
    data = data.json()
    poster_path = data['poster_path']
    full_path = "https://image.tmdb.org/t/p/w500/" + poster_path
    return full_path

def recommendation(movie):
    recommended_movie_names = []
    poster = []
    index = new[new['title'] == movie].index[0]
    distances = sorted(list(enumerate(similarity[index])),reverse=True,key=lambda x : x[1])
    for i in distances[1:11]:
        movie_id = new.iloc[i[0]].movie_id
        poster.append(fetch_postor(movie_id))
        recommended_movie_names.append(new.iloc[i[0]].title)
    return recommended_movie_names,poster

st.title('Movie Recommender System')

movie_ip = st.selectbox('Choose a Movie',movies_list)

btnip = st.button('Search')

if btnip:
    r_movie,m_poster = recommendation(movie_ip)
    
    cols = st.columns(10)

    for row in range(0, 10, 3):   # 0,3,6,9

        cols = st.columns(3)      # create 3 columns per row

        for col in range(3):
            i = row + col

            if i < 10:            # avoid index error for last row
                with cols[col]:
                    st.text(r_movie[i])
                    st.image(m_poster[i])