run: dependencies build

build: clean
    mkdir -p fdroid/repo
    bun index.ts --config=./config

clean:
    rm -rf fdroid/{repo/*.apk,metadata,tmp/repo_*}

test: clean
    mkdir -p fdroid/repo
    bun index.ts --config=./config.local --no-clean

dependencies:
    bun install --frozen-lockfile
