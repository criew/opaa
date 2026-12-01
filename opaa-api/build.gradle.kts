buildscript {
    dependencies {
        // Lifts the Jackson and Guava versions the build plugins pin on the buildscript classpath to
        // the CVE-fixed releases; the dependencyManagement override only reaches project configurations.
        classpath(platform(libs.jackson3.bom))
        classpath(platform(libs.jackson2.buildscript.bom))
        classpath(libs.guava.buildscript)
    }
}

plugins {
    java
    alias(libs.plugins.openapi.generator)
    alias(libs.plugins.spotless)
}

group = "io.opaa"
version = "0.0.1-SNAPSHOT"
description = "OPAA OpenAPI spec, generator config and shared domain enums"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

// The generated DTOs live in this module's own build directory and are never checked in - same
// rationale as backend/build.gradle.kts. Consuming modules (currently only :backend) get them
// transitively through this module's main sourceSet, so a spec-only change only invalidates this
// module's compileJava/openApiGenerate, not the whole backend. The spec is kept as one fragment per
// topic under src/main/openapi and merged into build/openapi-bundle/openapi/opaa-api.yaml. The
// generator and the tests (classpath resource /openapi/opaa-api.yaml) read only that bundle; the
// frontend merges the same fragments with frontend/scripts/bundle-openapi.mjs by the same rules.
val bundler by sourceSets.creating

val openApiFragmentDir = layout.projectDirectory.dir("src/main/openapi")
val openApiBundleDir = layout.buildDirectory.dir("openapi-bundle")
val openApiBundleFile = layout.buildDirectory.file("openapi-bundle/openapi/opaa-api.yaml")

val bundleOpenApi = tasks.register<JavaExec>("bundleOpenApi") {
    description = "Merges the OpenAPI fragments into the single spec all consumers read."
    group = "build"
    classpath = bundler.runtimeClasspath
    mainClass.set("io.opaa.api.bundler.OpenApiBundler")
    inputs.dir(openApiFragmentDir).withPathSensitivity(PathSensitivity.RELATIVE)
    outputs.file(openApiBundleFile)
    args(openApiFragmentDir.asFile.absolutePath, openApiBundleFile.get().asFile.absolutePath)
}

sourceSets {
    main {
        java.srcDir(layout.buildDirectory.dir("generated/openapi/src/main/java"))
        resources.srcDir(openApiBundleDir)
    }
}

tasks.named("processResources") {
    dependsOn(bundleOpenApi)
}

dependencies {
    // Version alignment only, not the Spring Boot plugin/autoconfiguration machinery: a plain
    // platform import of the BOM keeps the annotation libraries below on the exact versions Spring
    // Boot 4.1 resolves, instead of hand-pinned versions silently drifting out of sync on a future
    // Spring Boot upgrade.
    implementation(platform(libs.spring.boot.dependencies))

    // The generated io.opaa.api.dto classes (spring generator) reference these annotation types
    // regardless of the domain enums themselves being Spring-free - see the version catalog
    // comment above junit-jupiter for why the main sourceSet is not actually Spring-free.
    implementation(libs.bundles.opaa.api.generated.dto.deps)

    // Deliberately Spring-free: plain JUnit Jupiter/AssertJ plus SnakeYAML for the parity tests'
    // direct spec parsing, not the Spring Boot-managed test-deps bundle backend/build.gradle.kts
    // uses.
    "bundlerImplementation"(libs.snakeyaml)

    testImplementation(libs.bundles.opaa.api.test.deps)
    testImplementation(bundler.output)
    testRuntimeOnly(libs.junit.jupiter.engine)
    testRuntimeOnly(libs.opaa.api.junit.platform.launcher)
}

spotless {
    java {
        target("src/*/java/**/*.java")
        googleJavaFormat()
        removeUnusedImports()
        trimTrailingWhitespace()
        endWithNewline()
    }
    kotlinGradle {
        target("*.gradle.kts")
        trimTrailingWhitespace()
        leadingTabsToSpaces(4)
        endWithNewline()
    }
}

// Deutsche Texte in Quellen und Ressourcen sind UTF-8 - siehe backend/build.gradle.kts fuer die
// ausfuehrliche Begruendung (Windows-Plattform-Encoding faelscht sonst Umlaute).
tasks.withType<JavaCompile> {
    options.encoding = "UTF-8"
    options.compilerArgs.add("-parameters")
}

// Script-level val (not read inside a task action closure, so it stays configuration-cache-safe as
// a plain data literal) instead of reading it back off the task's typeMappings property: the :test
// task below passes its key set to SpecEnumParityTest as a system property, so that test's
// hand-maintained enum list is checked against the actual typeMappings keys rather than able to
// silently drift from them - a future typeMappings entry without a matching parity test case now
// fails the build instead of going unnoticed.
val typeMappingsConfig = mapOf(
    "DateTime" to "Instant",
    "date" to "LocalDate",
    "SpaceRole" to "SpaceRole",
    "SystemRole" to "SystemRole",
    "GroupKind" to "GroupKind",
    "GroupOrigin" to "GroupOrigin",
    "GroupState" to "GroupState",
    "GroupMechanism" to "GroupMechanism",
    "DirectorySyncOutcome" to "DirectorySyncOutcome",
    "DirectoryConnectorType" to "DirectoryConnectorType",
    "AssetOwnerType" to "AssetOwnerType",
    "AssetOrigin" to "AssetOrigin",
    "AgentPlanStep" to "AgentPlanStep",
    "AssetLockCause" to "AssetLockCause",
    "ToolCapability" to "ToolCapability",
    "ToolCapabilityBasis" to "ToolCapabilityBasis",
    "ToolCheckStatus" to "ToolCheckStatus",
    "ExternalAccessState" to "ExternalAccessState",
    "DocumentStatus" to "DocumentStatus",
    "AssetRole" to "AssetRole",
    "AccessBasis" to "AccessBasis",
    "AccessAsOfObjectType" to "AccessAsOfObjectType",
    "AccessAsOfSource" to "AccessAsOfSource",
    "PermissionSubjectType" to "PermissionSubjectType",
    "AssetGrantSubjectType" to "AssetGrantSubjectType",
    "PermissionTransferScope" to "PermissionTransferScope",
    "SuccessionKind" to "SuccessionKind",
    "SuccessionObjectType" to "SuccessionObjectType",
    "SuccessionAddressee" to "SuccessionAddressee",
    "SuccessionOwnerType" to "SuccessionOwnerType",
    "Capability" to "Capability",
    "CatalogVisibility" to "CatalogVisibility",
    "CatalogEntryStatus" to "CatalogEntryStatus",
    "CapabilitySubjectType" to "CapabilitySubjectType",
    "MetadataOrigin" to "MetadataOrigin",
    "DatePrecision" to "DatePrecision",
    "MetadataFilterMatch" to "MetadataFilterMatch",
    "EvidenceLevel" to "EvidenceLevel",
    "RetrievalStage" to "RetrievalStageName",
    "SearchModelRole" to "ModelRole",
    "SearchModelRoleState" to "ModelRoleCondition",
    "TextRecognitionConnectionType" to "TextRecognitionConnectionType",
    "RealtimeTranscriptionProtocol" to "RealtimeTranscriptionProtocol",
    "SearchDiagnosisContextType" to "DiagnosisContextType",
    "RetrievalCandidateOutcome" to "CandidateOutcome",
    "RetrievalVerdictReason" to "VerdictReason",
    "OwnAddressStock" to "OwnAddressStock",
    "AuditActorKind" to "ActorKind",
    "AuditSubjectKind" to "AuditSubjectKind",
    "AuditOutcome" to "AuditOutcome",
    "AuditObjectType" to "AuditObjectType",
    "AuditEventType" to "AuditEventType",
    "AuditIncidentScopePurpose" to "AuditIncidentScopePurpose",
    "AuditIncidentScopeStatus" to "AuditIncidentScopeStatus",
    "DiagnosticTargetKind" to "DiagnosticTargetKind",
    "ChatStatus" to "ChatStatus",
    "ChatRole" to "ChatRole",
    "ChatNoteItemKind" to "ChatNoteItemKind",
    "ChatAttachmentStatus" to "ChatAttachmentStatus",
    "ChatAttachmentMode" to "ChatAttachmentMode",
    "NotificationType" to "NotificationType",
    "ScheduleFrequency" to "ScheduleFrequency",
    "ScheduleWeekday" to "ScheduleWeekday",
    "IndexingRunMode" to "IndexingRunMode",
    "LibraryMetadataFieldType" to "LibraryMetadataFieldType",
    "LibraryMetadataSchemaChangeKind" to "LibraryMetadataSchemaChangeKind",
    "OrphanedOriginalSkipReason" to "OrphanedOriginalSkipReason",
    "ProviderType" to "ProviderType",
    "PasswordChangeReason" to "PasswordChangeReason",
    "MailEncryption" to "MailEncryption",
    "MalwareScanUnavailablePolicy" to "MalwareScanUnavailablePolicy",
    "LocalAccountState" to "LocalAccountState",
    "LockReason" to "LockReason",
    "ChatCleanupAfterLockStatus" to "ChatCleanupAfterLockStatus",
    "ChatCleanupHoldPurpose" to "ChatCleanupHoldPurpose",
    "LocalAccountActivity" to "LocalAccountActivity",
    "MailDeliveryPath" to "MailDeliveryPath",
    "ExternalAccessTokenStatus" to "ExternalAccessTokenStatus",
    "PromptVariableType" to "PromptVariableType",
    "ConnectionProfileSupport" to "ConnectionProfileSupport",
    "ConnectionAuthMethod" to "ConnectionAuthMethod",
    "ConnectionOwnership" to "ConnectionOwnership",
    "ProfileDefaultKind" to "ProfileDefaultKind",
    "PersonalSecretForm" to "PersonalSecretForm",
    "ConnectionLogEventType" to "ConnectionLogEventType",
    "ConnectionEndCause" to "ConnectionEndCause",
    "ConnectionLogOwnerKind" to "ConnectionLogOwnerKind",
    "ConnectedAccountState" to "ConnectedAccountState",
    "ConnectionAuthorizationPurpose" to "ConnectionAuthorizationPurpose",
    "Tip" to "Tip",
)

tasks.withType<Test> {
    useJUnitPlatform()
    // See the comment on typeMappingsConfig above: SpecEnumParityTest cross-checks its own
    // manually listed schema names against this key set. "DateTime" and "date" are excluded - they
    // are scalar substitutions, not domain enums mapped to an io.opaa.api.types class, so they have
    // no parity test case to check against.
    systemProperty(
        "opaa.api.typeMappingsKeys",
        (typeMappingsConfig.keys - setOf("DateTime", "date")).joinToString(","),
    )
}

tasks.named<org.openapitools.generator.gradle.plugin.tasks.GenerateTask>("openApiGenerate") {
    generatorName.set("spring")
    dependsOn(bundleOpenApi)
    inputSpec.set(openApiBundleFile.get().asFile.absolutePath)
    outputDir.set(layout.buildDirectory.dir("generated/openapi").get().asFile.absolutePath)
    modelPackage.set("io.opaa.api.dto")

    globalProperties.set(
        mapOf(
            "models" to "",
            "apis" to "false",
            "supportingFiles" to "false",
            "modelDocs" to "false",
            "modelTests" to "false",
            "apiDocs" to "false",
            "apiTests" to "false",
        )
    )

    configOptions.set(
        mapOf(
            "useSpringBoot3" to "true",
            "useJakartaEe" to "true",
            "useBeanValidation" to "true",
            "openApiNullable" to "false",
            "documentationProvider" to "none",
            "annotationLibrary" to "none",
            "dateLibrary" to "custom",
        )
    )

    typeMappings.set(typeMappingsConfig)
    importMappings.set(mapOf(
        "Instant" to "java.time.Instant",
        "LocalDate" to "java.time.LocalDate",
        "SpaceRole" to "io.opaa.api.types.SpaceRole",
        "SystemRole" to "io.opaa.api.types.SystemRole",
        "GroupKind" to "io.opaa.api.types.GroupKind",
        "GroupOrigin" to "io.opaa.api.types.GroupOrigin",
        "GroupState" to "io.opaa.api.types.GroupState",
        "GroupMechanism" to "io.opaa.api.types.GroupMechanism",
        "DirectorySyncOutcome" to "io.opaa.api.types.DirectorySyncOutcome",
        "DirectoryConnectorType" to "io.opaa.api.types.DirectoryConnectorType",
        "AssetOwnerType" to "io.opaa.api.types.AssetOwnerType",
        "AssetOrigin" to "io.opaa.api.types.AssetOrigin",
        "AgentPlanStep" to "io.opaa.api.types.AgentPlanStep",
        "AssetLockCause" to "io.opaa.api.types.AssetLockCause",
        "ToolCapability" to "io.opaa.api.types.ToolCapability",
        "ToolCapabilityBasis" to "io.opaa.api.types.ToolCapabilityBasis",
        "ToolCheckStatus" to "io.opaa.api.types.ToolCheckStatus",
        "ExternalAccessState" to "io.opaa.api.types.ExternalAccessState",
        "DocumentStatus" to "io.opaa.api.types.DocumentStatus",
        "AssetRole" to "io.opaa.api.types.AssetRole",
        "AccessBasis" to "io.opaa.api.types.AccessBasis",
        "AccessAsOfObjectType" to "io.opaa.api.types.AccessAsOfObjectType",
        "AccessAsOfSource" to "io.opaa.api.types.AccessAsOfSource",
        "PermissionSubjectType" to "io.opaa.api.types.PermissionSubjectType",
        "AssetGrantSubjectType" to "io.opaa.api.types.AssetGrantSubjectType",
        "PermissionTransferScope" to "io.opaa.api.types.PermissionTransferScope",
        "SuccessionKind" to "io.opaa.api.types.SuccessionKind",
        "SuccessionObjectType" to "io.opaa.api.types.SuccessionObjectType",
        "SuccessionAddressee" to "io.opaa.api.types.SuccessionAddressee",
        "SuccessionOwnerType" to "io.opaa.api.types.SuccessionOwnerType",
        "Capability" to "io.opaa.api.types.Capability",
        "CatalogVisibility" to "io.opaa.api.types.CatalogVisibility",
        "CatalogEntryStatus" to "io.opaa.api.types.CatalogEntryStatus",
        "CapabilitySubjectType" to "io.opaa.api.types.CapabilitySubjectType",
        "MetadataOrigin" to "io.opaa.api.types.MetadataOrigin",
        "DatePrecision" to "io.opaa.api.types.DatePrecision",
        "MetadataFilterMatch" to "io.opaa.api.types.MetadataFilterMatch",
        "EvidenceLevel" to "io.opaa.api.types.EvidenceLevel",
        "RetrievalStageName" to "io.opaa.api.types.RetrievalStageName",
        "ModelRole" to "io.opaa.api.types.ModelRole",
        "ModelRoleCondition" to "io.opaa.api.types.ModelRoleCondition",
        "TextRecognitionConnectionType" to "io.opaa.api.types.TextRecognitionConnectionType",
        "RealtimeTranscriptionProtocol" to "io.opaa.api.types.RealtimeTranscriptionProtocol",
        "DiagnosisContextType" to "io.opaa.api.types.DiagnosisContextType",
        "CandidateOutcome" to "io.opaa.api.types.CandidateOutcome",
        "VerdictReason" to "io.opaa.api.types.VerdictReason",
        "OwnAddressStock" to "io.opaa.api.types.OwnAddressStock",
        "ActorKind" to "io.opaa.api.types.ActorKind",
        "AuditSubjectKind" to "io.opaa.api.types.AuditSubjectKind",
        "AuditOutcome" to "io.opaa.api.types.AuditOutcome",
        "AuditObjectType" to "io.opaa.api.types.AuditObjectType",
        "AuditEventType" to "io.opaa.api.types.AuditEventType",
        "AuditIncidentScopePurpose" to "io.opaa.api.types.AuditIncidentScopePurpose",
        "AuditIncidentScopeStatus" to "io.opaa.api.types.AuditIncidentScopeStatus",
        "DiagnosticTargetKind" to "io.opaa.api.types.DiagnosticTargetKind",
        "ChatStatus" to "io.opaa.api.types.ChatStatus",
        "ChatRole" to "io.opaa.api.types.ChatRole",
        "ChatNoteItemKind" to "io.opaa.api.types.ChatNoteItemKind",
        "ChatAttachmentStatus" to "io.opaa.api.types.ChatAttachmentStatus",
        "ChatAttachmentMode" to "io.opaa.api.types.ChatAttachmentMode",
        "NotificationType" to "io.opaa.api.types.NotificationType",
        "ScheduleFrequency" to "io.opaa.api.types.ScheduleFrequency",
        "ScheduleWeekday" to "io.opaa.api.types.ScheduleWeekday",
        "IndexingRunMode" to "io.opaa.api.types.IndexingRunMode",
        "LibraryMetadataFieldType" to "io.opaa.api.types.LibraryMetadataFieldType",
        "LibraryMetadataSchemaChangeKind" to "io.opaa.api.types.LibraryMetadataSchemaChangeKind",
        "OrphanedOriginalSkipReason" to "io.opaa.api.types.OrphanedOriginalSkipReason",
        "ProviderType" to "io.opaa.api.types.ProviderType",
        "PasswordChangeReason" to "io.opaa.api.types.PasswordChangeReason",
        "MailEncryption" to "io.opaa.api.types.MailEncryption",
        "MalwareScanUnavailablePolicy" to "io.opaa.api.types.MalwareScanUnavailablePolicy",
        "LocalAccountState" to "io.opaa.api.types.LocalAccountState",
        "LockReason" to "io.opaa.api.types.LockReason",
        "ChatCleanupAfterLockStatus" to "io.opaa.api.types.ChatCleanupAfterLockStatus",
        "ChatCleanupHoldPurpose" to "io.opaa.api.types.ChatCleanupHoldPurpose",
        "LocalAccountActivity" to "io.opaa.api.types.LocalAccountActivity",
        "MailDeliveryPath" to "io.opaa.api.types.MailDeliveryPath",
        "ExternalAccessTokenStatus" to "io.opaa.api.types.ExternalAccessTokenStatus",
        "PromptVariableType" to "io.opaa.api.types.PromptVariableType",
        "ConnectionProfileSupport" to "io.opaa.api.types.ConnectionProfileSupport",
        "ConnectionAuthMethod" to "io.opaa.api.types.ConnectionAuthMethod",
        "ConnectionOwnership" to "io.opaa.api.types.ConnectionOwnership",
        "ProfileDefaultKind" to "io.opaa.api.types.ProfileDefaultKind",
        "PersonalSecretForm" to "io.opaa.api.types.PersonalSecretForm",
        "ConnectionLogEventType" to "io.opaa.api.types.ConnectionLogEventType",
        "ConnectionEndCause" to "io.opaa.api.types.ConnectionEndCause",
        "ConnectionLogOwnerKind" to "io.opaa.api.types.ConnectionLogOwnerKind",
        "ConnectedAccountState" to "io.opaa.api.types.ConnectedAccountState",
        "ConnectionAuthorizationPurpose" to "io.opaa.api.types.ConnectionAuthorizationPurpose",
        "Tip" to "io.opaa.api.types.Tip",
    ))
}

tasks.named<org.openapitools.generator.gradle.plugin.tasks.GenerateTask>("openApiGenerate") {
    // Local copies inside the configure block on purpose: the doLast action must not reference
    // script-level members (layout, file(...), top-level vals - those are fields of the script
    // class), or the closure drags the whole build script into the configuration cache, which
    // Gradle rejects ("cannot serialize Gradle script object references").
    val generatedDtoDir = project.layout.buildDirectory.dir("generated/openapi/src/main/java/io/opaa/api/dto")
    // Candidate file names to remove are derived from typeMappings instead of a hand-maintained
    // list. With the currently pinned generator version, a schema fully covered by typeMappings
    // emits no model file at all, so this list is empty in practice - it is a safety net for a
    // future generator version that goes back to emitting one (an earlier version of this plugin
    // did; that mismatch is the whole reason this doLast block exists). Both the OpenAPI schema
    // name (the typeMappings key, e.g. "AuditActorKind") and the mapped Java type name (the value,
    // e.g. "ActorKind") are included defensively, since it is not contractually specified which one
    // a future generator version would use for the file name. "DateTime"/"Instant" and
    // "date"/"LocalDate" are excluded: they are scalar substitutions, not domain enums, and name no
    // generated model file.
    val scalarMappings = setOf("DateTime", "Instant", "date", "LocalDate")
    val generatedEnumFileNames =
        typeMappings.map { mappings ->
            (mappings.keys + mappings.values)
                .filter { it !in scalarMappings }
                .map { "$it.java" }
        }
    doLast {
        val generatedDir = generatedDtoDir.get().asFile
        generatedEnumFileNames.get().forEach { fileName -> File(generatedDir, fileName).delete() }
    }
}

tasks.named("compileJava") {
    dependsOn("openApiGenerate")
}

// The generator turns each OpenAPI schema description into a Javadoc comment verbatim; those are
// free-form spec text (Markdown-ish, occasional bare "&"/"<...>"), not Javadoc, so they trip
// doclint on generated io.opaa.api.dto classes with no source to fix. The checked-in io.opaa.api.types
// enums stay covered.
tasks.named<Javadoc>("javadoc") {
    exclude("io/opaa/api/dto/**")
}
