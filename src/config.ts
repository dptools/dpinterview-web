import {version} from "../package.json";
const DEFAULT_FILE_URL = new URL("http://localhost:45000/payload")

interface Config {
    readonly fileUrl: URL;
    readonly version: string;
}

function get_base_url(default_url: URL): URL {
    if (!process.env.FILE_BASE_URL) {
        // unset: Use default value
        return default_url;
    } else if (URL.canParse(process.env.FILE_BASE_URL, default_url)) {
        // set and parseable: use
        return new URL(process.env.FILE_BASE_URL, default_url)
    } else {
        // set but invalid: use default
        return default_url;
    }
}

function configFactory(): Config {

    return {
        fileUrl: get_base_url(DEFAULT_FILE_URL),
        version: version,
    }

}

export const config: Config = configFactory()