import { INSTAGRAM_URL } from '../config'
import { HOME_PATH } from '../router'
import { Link } from './Link'

export function Header() {
  return (
    <header className="header">
      <Link className="header__logo" href={HOME_PATH} aria-label="Sophie Roman — home">
        Sophie Roman
      </Link>
      <a className="header__link" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
        Instagram
      </a>
    </header>
  )
}
