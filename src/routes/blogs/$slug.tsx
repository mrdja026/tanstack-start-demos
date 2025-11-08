import { createFileRoute, notFound } from '@tanstack/react-router'
import showdown from 'showdown'
import { getBlogPostBySlug } from '@/lib/blog-utils.server'

export const Route = createFileRoute('/blogs/$slug')({
  loader: ({ params }) => {
    const post = getBlogPostBySlug(params.slug)
    if (!post) {
      throw notFound()
    }
    return { post }
  },
  component: BlogPostComponent,
})

function BlogPostComponent() {
  const { post } = Route.useLoaderData()
  const converter = new showdown.Converter({
    flavor: 'github',
    tables: true,
    strikethrough: true,
    tasklists: true,
  })

  const htmlContent = converter.makeHtml(post.content)

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <article>
        <header className="mb-8 pb-6 border-b border-gray-200 dark:border-gray-700">
          <h1 className="text-4xl font-bold mb-4 text-gray-900 dark:text-white">
            {post.metadata.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4 mb-4">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <span className="font-semibold">
                By {post.metadata.author.name}
              </span>
              <span className="mx-2">•</span>
              <time dateTime={post.metadata.published_at}>
                {new Date(post.metadata.published_at).toLocaleDateString(
                  'en-US',
                  {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  },
                )}
              </time>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {post.metadata.tags.map((tag) => (
              <span
                key={tag}
                className="px-3 py-1 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-full"
              >
                {tag}
              </span>
            ))}
          </div>
        </header>

        <div
          className="blog-content text-gray-800 dark:text-gray-200"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />
      </article>
    </div>
  )
}
