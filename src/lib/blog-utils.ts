import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'

export interface BlogPostMetadata {
  title: string
  slug: string
  tags: Array<string>
  author: {
    name: string
    bio: string
    social: {
      github?: string
      linkedin?: string
      website?: string
    }
  }
  published_at: string
  excerpt: string
}

export interface BlogPost {
  metadata: BlogPostMetadata
  content: string
  rawContent: string
}

const dataDirectory = path.join(process.cwd(), 'data')

export function getAllBlogPosts(): Array<BlogPostMetadata> {
  const fileNames = fs.readdirSync(dataDirectory)
  const allPostsData = fileNames
    .filter((fileName) => fileName.endsWith('.md'))
    .map((fileName) => {
      const fullPath = path.join(dataDirectory, fileName)
      const fileContents = fs.readFileSync(fullPath, 'utf8')
      const { data } = matter(fileContents)

      return {
        title: data.title || '',
        slug: data.slug || '',
        tags: data.tags || [],
        author: data.author || {
          name: '',
          bio: '',
          social: {},
        },
        published_at: data.published_at || '',
        excerpt: data.excerpt || '',
      } as BlogPostMetadata
    })
    .filter((post) => post.slug) // Filter out posts without slugs

  // Sort by published_at date (newest first)
  return allPostsData.sort((a, b) => {
    const dateA = new Date(a.published_at).getTime()
    const dateB = new Date(b.published_at).getTime()
    return dateB - dateA
  })
}

export function getBlogPostBySlug(slug: string): BlogPost | null {
  const fileNames = fs.readdirSync(dataDirectory)

  // Find the file that matches the slug
  for (const file of fileNames) {
    if (!file.endsWith('.md')) continue

    const fullPath = path.join(dataDirectory, file)
    const fileContents = fs.readFileSync(fullPath, 'utf8')
    const { data, content } = matter(fileContents)

    if (data.slug === slug) {
      return {
        metadata: {
          title: data.title || '',
          slug: data.slug || '',
          tags: data.tags || [],
          author: data.author || {
            name: '',
            bio: '',
            social: {},
          },
          published_at: data.published_at || '',
          excerpt: data.excerpt || '',
        },
        content,
        rawContent: fileContents,
      }
    }
  }

  return null
}

