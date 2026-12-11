// vue-tsc also checks upstream's generated client in ../console/src/api, which is not
// strict-clean (and not ours to fix). Report and fail only on errors in this project.
import { spawnSync } from 'node:child_process'

const r = spawnSync('npx', ['vue-tsc', '--noEmit', '--pretty', 'false'], { encoding: 'utf8', shell: true })
const lines = `${r.stdout}${r.stderr}`.split(/\r?\n/)
const own = lines.filter((l) => /^src[\/].*error TS/.test(l))
const foreign = lines.filter((l) => /error TS/.test(l) && !/^src[\/]/.test(l)).length
for (const l of own) console.error(l)
if (foreign) console.log(`typecheck: ${foreign} error(s) in upstream's generated client ignored`)
process.exit(own.length ? 1 : 0)
