/** Splits an answer into plain text and source numbers: "Nine [1, 2]." gives "Nine ", 1, 2, ".". */
export function splitCitations(answer, sourceCount) {
  return answer.split(/(\[\d+(?:\s*,\s*\d+)*\])/).flatMap((part, index) => {
    if (index % 2 === 0) return part ? [{ text: part }] : []
    const numbers = part.slice(1, -1).split(',').map(Number)
    return numbers.every((number) => number >= 1 && number <= sourceCount)
      ? numbers.map((number) => ({ source: number }))
      : [{ text: part }]
  })
}
