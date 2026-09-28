import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
})

export const queryKeys = {
  dashboard: (userId) => ['user-data', userId, 'dashboard'],
  jobs: (userId, params) => ['user-data', userId, 'jobs', params],
  job: (userId, jobId) => ['user-data', userId, 'jobs', jobId],
  todos: (userId, params) => ['user-data', userId, 'todos', params],
  preparationTodos: (userId, applicationId, jobId) => ['user-data', userId, 'preparation-todos', applicationId, jobId],
  calendar: (userId, start, end) => ['user-data', userId, 'calendar', start, end],
  jobApplicationReferences: (userId) => ['user-data', userId, 'job-application-references'],
  applicationReferences: (userId) => ['user-data', userId, 'application-references'],
  applications: (userId, params) => ['user-data', userId, 'applications', params],
  application: (userId, applicationId) => ['user-data', userId, 'applications', applicationId],
  jobImports: (userId, params) => ['user-data', userId, 'job-imports', params],
  career: (userId) => ['user-data', userId, 'career'],
  documents: (userId, params) => ['user-data', userId, 'documents', params],
  document: (userId, documentId) => ['user-data', userId, 'documents', documentId],
  interviews: (userId, params) => ['user-data', userId, 'interviews', params],
  interview: (userId, interviewId) => ['user-data', userId, 'interviews', interviewId],
  interviewDocuments: (userId) => ['user-data', userId, 'interview-documents'],
  analytics: (userId, start, end) => ['user-data', userId, 'analytics', start, end],
}
