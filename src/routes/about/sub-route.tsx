import { Await, createFileRoute } from '@tanstack/react-router'

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const Route = createFileRoute('/about/sub-route')({
  loader: () => {
    const slow_response = delay(3000)
      .then(() => fetch('https://swapi.dev/api/people'))
      .then((res) => res.json()) as Promise<{
      results: Array<{
        name: string
      }>
    }>
    return {
      fastData: 'fast_data',
      defered: slow_response,
    }
  },
  gcTime: 0,
  component: DeferedComponent,
})

function DeferedComponent() {
  const loaderData = Route.useLoaderData()
  const { defered, fastData } = loaderData
  return (
    <Await promise={defered} fallback={<p>{fastData}</p>}>
      {(peopleData) => {
        return (
          <p>
            Data loaded:{' '}
            {peopleData.results.map((person) => person.name).join(', ')}
          </p>
        )
      }}
    </Await>
  )
}
