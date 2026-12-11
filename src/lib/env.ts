/**
 * Build context. Netlify sets CONTEXT to "production", "deploy-preview" or
 * "branch-deploy", and BRANCH to the git branch being built. Anything other
 * than a production build is treated as a preview: it gets `noindex` and a
 * visible "Preview build" strip.
 *
 * A preview can be published to production by hand in Netlify ("Publish
 * deploy"), which serves its HTML as-is. So drafts are limited to the previews
 * that exist to review content: pull-request previews and CMS branches
 * (cms-*). Other branch deploys never contain drafts.
 */
const context = process.env.CONTEXT ?? (import.meta.env.DEV ? 'dev' : 'production');
const branch = process.env.BRANCH ?? process.env.HEAD ?? '';

export const isProductionDeploy = context === 'production';

/** Previews where drafts are useful: PR deploy previews and Keystatic's cms-* branches. */
const isContentPreview = context === 'deploy-preview' || (context === 'branch-deploy' && branch.startsWith('cms-'));

/** Drafts: `astro dev`, or content previews with SHOW_DRAFTS=true. Never production or other branch deploys. */
export const showDrafts =
  !isProductionDeploy && (import.meta.env.DEV || (isContentPreview && process.env.SHOW_DRAFTS === 'true'));

export const noindex = !isProductionDeploy;

/** Shown on every non-production build, so a preview served by mistake is obvious. */
export const previewLabel =
  isProductionDeploy || import.meta.env.DEV ? undefined : `${context}${branch ? ` · ${branch}` : ''}`;
