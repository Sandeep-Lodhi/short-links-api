import { customAlphabet } from 'nanoid';

// No look-alike characters (0/O, 1/l/I), so a code is easy to read and type.
const alphabet = '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
export const generateCode = customAlphabet(alphabet, 7);

// Paths the app itself uses. They cannot be taken as an alias.
export const RESERVED_CODES = new Set(['api', 'health', 'docs', 'favicon.ico', 'robots.txt']);
