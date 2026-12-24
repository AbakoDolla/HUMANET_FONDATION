import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { createElement, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const server = await createServer({
  appType: 'custom',
  server: { middlewareMode: true },
})

let markup
try {
  const { Projects, Team } = await server.ssrLoadModule('/src/components/TeamProjects.tsx')
  markup = renderToStaticMarkup(createElement(Fragment, null, createElement(Team), createElement(Projects)))
} finally {
  await server.close()
}

describe('présentation de l’équipe et des projets', () => {
  it('ne montre ni avertissement de section ni badge sur les couvertures', () => {
    assert.doesNotMatch(markup, /Les visuels et plans sont des documents de présentation\./)
    assert.doesNotMatch(markup, /Illustration · réalisation non confirmée/)
    assert.equal(
      [...markup.matchAll(/Ces documents sont indicatifs et ne confirment pas la réalisation du projet\./g)].length,
      2,
    )
  })

  it('relie chaque personne à son projet et chaque projet à son responsable', () => {
    const targets = new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))
    const links = [...markup.matchAll(/\shref="#([^"]+)"/g)].map((match) => match[1])

    assert.equal(links.length, 4)
    for (const target of links) assert.ok(targets.has(target), target)
  })

  it('sert tous les portraits, visuels et plans référencés', () => {
    const sources = new Set(
      [...markup.matchAll(/(?:src|href)="\/assets\/((?:team|projects)\/[^"]+)"/g)]
        .map((match) => match[1]),
    )

    assert.ok(sources.size > 0)
    for (const source of sources) {
      assert.ok(existsSync(join(process.cwd(), 'public', 'assets', source)), source)
    }
  })
})
