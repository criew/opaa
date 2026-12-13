// Plugins, the buildscript classpath and dependencies come from Google's byte-identical Maven
// Central mirror first: Central answers CI runners with 403 at times, and Gradle neither retries a
// 403 nor falls through to the next repository. Only a 404 moves on, to Central for releases the
// mirror lacks, then to the Plugin Portal. The plugins listed under exclusiveContent are not on
// Central and come from the Portal exclusively, so a Central 403/429 cannot fail them; a newly
// added Portal-only plugin (marker and module) belongs there. Checksums are pinned in
// gradle/verification-metadata.xml whichever repository serves a file.
pluginManagement {
    repositories {
        exclusiveContent {
            forRepository { gradlePluginPortal() }
            filter {
                includeModule("org.cyclonedx.bom", "org.cyclonedx.bom.gradle.plugin")
                includeModule("org.cyclonedx", "cyclonedx-gradle-plugin")
                includeModule("org.openapi.generator", "org.openapi.generator.gradle.plugin")
                includeModule("org.openapitools", "openapi-generator-gradle-plugin")
            }
        }
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
        gradlePluginPortal()
    }
}

// The only project repositories, in the order above without the Portal.
dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories {
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}

rootProject.name = "backend"

// opaa-api: the OpenAPI spec, the Java generator config (incl. the typeMappings
// mechanics) and the shared domain enums the typeMappings point at live in their own
// module so a spec-only change invalidates just that module, not backend's whole 240+-class
// sourceSet. Its directory is a top-level sibling of backend/ (not nested under it), but the
// Gradle root stays here: the wrapper, CI's `working-directory: backend/`, and the Docker/cache
// setup all already assume backend/ is the Gradle invocation root, and none of that needs to move
// just because a second module joined the build.
include(":opaa-api")
project(":opaa-api").projectDir = file("../opaa-api")
