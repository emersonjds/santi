import { useState } from 'react'

/** A menu item leaves with its menu; the menu's trigger (Radix labels the menu with it) takes the focus back instead. */
const openerOf = (active: Element | null) => {
  const menu = active?.closest('[role="menu"]')
  const trigger =
    menu && document.getElementById(menu.getAttribute('aria-labelledby') ?? '')
  return trigger ?? active
}

/** Radix gives the focus back only to a `DialogTrigger`; a dialog opened by state (a menu item, a key) gives it back to whatever held it when it opened. Pass the result as `onCloseAutoFocus`. */
export const useReturnFocus = () => {
  const [opener] = useState(() => openerOf(document.activeElement))
  return (event: Event) => {
    if (!(opener instanceof HTMLElement) || !opener.isConnected) return
    event.preventDefault()
    opener.focus()
  }
}
