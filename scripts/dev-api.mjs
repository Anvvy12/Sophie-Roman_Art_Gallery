// Локальный запуск PHP API: php -S 127.0.0.1:8000 с локальным php.ini.
// Vite проксирует /api на этот адрес (см. vite.config.ts).
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const backend = join(root, 'backend')

// PHP_BIN → PHP из пакета winget (работает, даже если PATH ещё не обновился) → php из PATH.
function findWingetPhp() {
  const packages = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages')
  if (!existsSync(packages)) return null
  const dir = readdirSync(packages)
    .filter((name) => name.startsWith('PHP.PHP.'))
    .sort()
    .reverse()
    .find((name) => existsSync(join(packages, name, 'php.exe')))
  return dir ? join(packages, dir, 'php.exe') : null
}
const php = process.env.PHP_BIN ?? findWingetPhp() ?? 'php'

let phpBinary
try {
  phpBinary = execFileSync(php, ['-n', '-r', 'echo PHP_BINARY;'], { encoding: 'utf8' })
} catch {
  console.error('PHP не найден. Установи PHP 8.1+ (winget install PHP.PHP.8.4) или укажи путь в PHP_BIN.')
  process.exit(1)
}

const args = [
  '-c', join(backend, 'dev', 'php.ini'),
  '-d', `extension_dir=${join(dirname(phpBinary), 'ext')}`,
  ...process.argv.slice(2),
]

// Без аргументов — веб-сервер; с аргументами — запуск скрипта (seed, create-admin).
const serve = process.argv.length <= 2
if (serve) args.push('-S', '127.0.0.1:8000', '-t', backend, join(backend, 'dev-router.php'))

const child = spawn(phpBinary, args, { stdio: 'inherit', cwd: root })
child.on('exit', (code) => process.exit(code ?? 0))
