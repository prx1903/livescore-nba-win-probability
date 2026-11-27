"""The Docker image gets every file the Streamlit app reads, and nothing large.
Run: python tests/test_docker_files.py   (checks the files only; building the image runs on GitHub, .github/workflows/docker.yml)"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import _js

ROOT = _js.ROOT
read = lambda *p: open(os.path.join(ROOT, *p), encoding='utf-8').read()


def test_image_gets_the_files_the_app_reads():
    docker, ignore = read('Dockerfile'), read('.dockerignore')
    allowed = {line[1:].strip() for line in ignore.splitlines() if line.startswith('!')}
    copied = set(re.findall(r'^COPY (\S+) ', docker, re.M))
    app = read('app', 'streamlit', 'app.py')
    assert "'docs' / 'index.html'" in app                       # the file the app shows
    assert {'requirements-app.txt', 'docs/index.html', 'app/streamlit/app.py'} == copied == allowed
    assert '*' in [l.strip() for l in ignore.splitlines()]      # everything else is left out
    assert 'app/streamlit/app.py' in docker.split('ENTRYPOINT', 1)[1]


def test_app_requirements_match_the_main_requirements():
    # the image pins the Streamlit version; the main list must allow it
    pin = re.search(r'^streamlit==([\d.]+)$', read('requirements-app.txt'), re.M).group(1)
    low = re.search(r'^streamlit>=([\d.]+)', read('requirements.txt'), re.M).group(1)
    as_tuple = lambda v: tuple(int(x) for x in v.split('.'))
    assert as_tuple(pin) >= as_tuple(low), (pin, low)


def test_image_runs_as_a_normal_user_with_a_health_check():
    docker = read('Dockerfile')
    assert re.search(r'^USER (?!root)\S+', docker, re.M) and 'HEALTHCHECK' in docker and '/_stcore/health' in docker


if __name__ == '__main__':
    _js.run_tests(globals())
