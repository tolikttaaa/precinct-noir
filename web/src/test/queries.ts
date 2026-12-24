/**
 * Finds a case-log line by its whole text: the players' names in it are highlighted in their own
 * elements, so the line's text is split across several nodes.
 */
export const logLine = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === 'LI' && element.textContent === text
