set dotenv-load
run: dependencies decrypt-config build publish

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

decrypt-config:
    sops decrypt config.yaml > fdroid/config.yml
    sops decrypt keystore.p12 > fdroid/keystore.p12
    chmod 0600 fdroid/keystore.p12 fdroid/config.yml

publish:
    sops exec-env wrangler.env 'wrangler deploy'
