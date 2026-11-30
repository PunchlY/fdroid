run: dependencies build

clean:
    rm -rf fdroid/{repo/*.apk,metadata,tmp/repo_*}

build: clean
    mkdir -p fdroid/repo
    bun index.ts --config=./config

test: clean
    mkdir -p fdroid/repo
    bun index.ts --config=./config.local --no-clean

dependencies:
    bun install --frozen-lockfile
