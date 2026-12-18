import {config} from "@/config";
import {type ClassValue, clsx} from "clsx"
import {twMerge} from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export function makeFileUrl(path: string) {
    // Trim leading slash if it exists so we append to the base url's path
    if (path.startsWith("/")) {
        path = path.slice(1);
    }
    return new URL(path, config.fileUrl);
}