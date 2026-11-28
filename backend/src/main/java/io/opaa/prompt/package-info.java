/**
 * The prompt library asset type with its prompts and variables. Builds on {@code io.opaa.asset} and
 * roles only; does not know {@code io.opaa.library}, and no business package knows it ({@code
 * PermissionPackageBoundaryTest}, {@code ModularArchitectureTest}). The query path reaches it from
 * above via {@link io.opaa.prompt.PromptService}.
 */
package io.opaa.prompt;
