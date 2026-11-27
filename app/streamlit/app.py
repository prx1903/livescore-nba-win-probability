"""Streamlit app: shows the built demo page (docs/index.html) as a full-window application.

Run from the repository root:
    pip install streamlit
    streamlit run app/streamlit/app.py

The game screen is the page itself (it draws 60 frames per second in the browser, which Streamlit widgets
cannot do), so both show exactly the same numbers. All controls (game list, play, speed, theme) are in the page.
Rebuild the page with: python -I app/demo/build_page.py"""
from pathlib import Path

import streamlit as st

PAGE = Path(__file__).resolve().parents[2] / 'docs' / 'index.html'
TITLE = 'NBA - Livescore'
FALLBACK_HEIGHT = 900      # px; only for older Streamlit versions without st.iframe

st.set_page_config(page_title=TITLE, page_icon='🏀', layout='wide', initial_sidebar_state='collapsed',
                   menu_items={'Get help': None, 'Report a bug': None, 'About': None})

# The page has its own header, controls and margins: hide Streamlit's toolbar, menu and footer, remove the padding
# around the content and pin the page to the browser window (it scrolls inside its own frame, so there is one
# scroll bar and the page's sticky header stays in view).
st.markdown(f'''<style>
header[data-testid="stHeader"], [data-testid="stToolbar"], [data-testid="stDecoration"],
[data-testid="stStatusWidget"], #MainMenu, footer {{display:none !important}}
.block-container, [data-testid="stMainBlockContainer"] {{padding:0 !important; max-width:100% !important}}
[data-testid="stVerticalBlock"] {{gap:0 !important}}
[data-testid="stAppViewContainer"] > .main, [data-testid="stMain"] {{overflow:hidden}}
/* the frame is pinned to the browser window, so Streamlit's own layout (spacing above the frame, browser zoom)
   can never push its bottom out of view: the page scrolls inside the frame and its last row is always reachable.
   Selected three ways: the frame's title is "st.iframe" in some Streamlit versions and the app title in others */
iframe[data-testid="stIFrame"], iframe[title="{TITLE}"], [data-testid="stMain"] iframe {{
  position:fixed; inset:0; width:100vw !important; height:100vh !important; border:0; z-index:999990}}
html, body {{overflow:hidden !important}}
</style>''', unsafe_allow_html=True)

if not PAGE.exists():
    st.error(f'{PAGE} not found. Build the page first: python -I app/demo/build_page.py')
    st.stop()

html = PAGE.read_text(encoding='utf-8')
if hasattr(st, 'iframe'):                       # current Streamlit
    st.iframe(html, height=FALLBACK_HEIGHT, alt=TITLE)
else:                                           # older Streamlit: the previous function for the same job
    import streamlit.components.v1 as components
    components.html(html, height=FALLBACK_HEIGHT, scrolling=True)
