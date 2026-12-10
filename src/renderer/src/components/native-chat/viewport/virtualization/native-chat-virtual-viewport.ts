import { observeElementRect, type VirtualizerOptions } from '@tanstack/react-virtual'

type TranscriptOptions = VirtualizerOptions<HTMLDivElement, Element>

// A vertical list's mounted range depends on viewport height. Width changes reflow mounted rows in CSS.
export const observeTranscriptHeight: TranscriptOptions['observeElementRect'] = (
  instance,
  notify
) => {
  let height: number | undefined
  return observeElementRect(instance, (rect) => {
    if (height !== rect.height) {
      height = rect.height
      notify(rect)
    }
  })
}
