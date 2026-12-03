FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
# Repo-root build context: backend/settings.gradle.kts includes the sibling
# opaa-api/ module by relative path, so both directory trees must exist under /app in the same
# layout as the repo, not just backend/'s own contents.
COPY backend/build.gradle.kts backend/settings.gradle.kts backend/gradle.properties backend/
COPY backend/gradle/ backend/gradle/
COPY backend/gradlew backend/
COPY opaa-api/build.gradle.kts opaa-api/
WORKDIR /app/backend
# Dependency warm-up. Its output is reduced to repository requests answered with an error status
# or 404 (status and URL, logged by Gradle only at --info). Only lines with the URL of the artifact
# the next step fails on, at the repository hosting it, name its cause; no such line means no HTTP
# response arrived for it.
RUN chmod +x gradlew && { ./gradlew dependencies --no-daemon --info 2>&1 | grep -F -e "Failed to get resource" -e "Resource missing" || true; }
WORKDIR /app
COPY backend/src/ backend/src/
COPY opaa-api/src/ opaa-api/src/
WORKDIR /app/backend
# The container health check of the Compose stack: a class of its own outside the application,
# compiled against java.base alone, so a check starts a small JVM without the application.
COPY backend/docker/HealthProbe.java docker/
RUN "$JAVA_HOME/bin/javac" --release 21 -d /app/probe docker/HealthProbe.java
# Version the backend reports (start line, /actuator/info). A release build passes the version of
# its tag, a main build 0.0.0-dev+<commit>; left empty, Gradle keeps its development placeholder. Declared after the dependency layer
# so that changing it does not invalidate the downloaded dependencies.
ARG OPAA_VERSION=
RUN ./gradlew bootJar --no-daemon -x test "-PopaaVersion=${OPAA_VERSION}"

# Custom Java runtime (ADR-0029). java.se is the whole Java SE API including
# java.desktop, which PDFBox and POI require; the jdk.* modules below are service providers the
# JDK loads reflectively, so no dependency analysis derives them: TLS ciphers (crypto.ec,
# crypto.cryptoki), non-UTF-8 charsets of imported documents (charsets), German formatting
# (localedata), DNS/JNDI (naming.dns), sun.misc.Unsafe used by Hibernate and Spring (unsupported),
# ZIP filesystem access (zipfs), and the diagnostic surface an operator has left on a shell-less
# image: jdk.jcmd (it pulls in jdk.attach) is what makes a thread or heap dump reachable at all
# without a shell, jfr/management.agent/jdwp.agent complement it. A missing module surfaces only at
# runtime; the E2E suite, not the build, is what keeps this list honest.
FROM eclipse-temurin:21-jdk AS jlink
RUN "$JAVA_HOME/bin/jlink" \
    --add-modules java.se,jdk.charsets,jdk.crypto.cryptoki,jdk.crypto.ec,jdk.dynalink,jdk.jcmd,jdk.jdwp.agent,jdk.jfr,jdk.localedata,jdk.management,jdk.management.agent,jdk.naming.dns,jdk.net,jdk.security.auth,jdk.unsupported,jdk.zipfs \
    --strip-debug --no-man-pages --no-header-files --compress=zip-6 \
    --output /javaruntime

# The mount points of the runtime image, owned by the unprivileged uid below. A skeleton stage
# because the runtime stage has no shell for mkdir/chown, and COPY --from carries the ownership of
# the source stage. /app/uploads is the only directory the application writes to
# (io.opaa.knowledge.FilesystemUploadedOriginalStore); /app/documents is read-only in practice but is
# created here so both mount points exist with the same owner. A *named volume* mounted onto either
# of them inherits that ownership from the image, a bind mount does not - the host directory's own
# owner governs there (docs/handbuch/betrieb/docker-compose.md, "Nicht-root-Betrieb des Backend-Containers").
FROM eclipse-temurin:21-jdk AS appdirs
RUN mkdir -p /skel/app/documents /skel/app/uploads && chown -R 65532:65532 /skel/app

# Distroless ships glibc and none of the OS packages a JDK base image carries: no fontconfig (and
# with it no libexpat), no coreutils, no p11-kit, no tar, wget, gnupg or perl, no pebble. The
# runtime above is self-contained - cacerts, time-zone database and locale data come from the JDK,
# not from OS packages - so the base has to provide no more than the C library. The -nossl variant
# over plain base for the same reason: the JVM brings its own TLS stack and never links libssl.
# The :nonroot tag sets Config.User to 65532 and is redundant next to the explicit USER below - the
# account itself is in the untagged base too. Kept as the second lock: whoever drops one of the two
# still gets an unprivileged process.
FROM gcr.io/distroless/base-nossl-debian13:nonroot AS runtime
# glibc reports the POSIX charset ANSI_X3.4-1968 without a compiled locale, which the JVM adopts as
# sun.jnu.encoding - file *names* carrying umlauts (a document library's normal case) would then be
# unreadable. Distroless strips /usr/lib/locale, so the one built-in locale is copied back in;
# language and country are pinned to the values the Temurin base used to export via LANG, so the
# default Locale stays en_US across this change. The compiled locale format is glibc-version
# specific, so this Debian release must move together with the distroless base above - a lone bump
# to debian:14-slim would not fail the build, it would silently fall back to ANSI_X3.4-1968.
COPY --from=debian:13-slim /usr/lib/locale/C.utf8 /usr/lib/locale/C.utf8
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="${JAVA_HOME}/bin:${PATH}"
COPY --from=jlink /javaruntime ${JAVA_HOME}
COPY --from=appdirs /skel/ /
WORKDIR /app
# The absolute form of the application default ./uploads, so the path does not depend on the
# working directory of whoever starts the image.
ENV OPAA_UPLOAD_STORAGE_PATH=/app/uploads
# The commit the image was built from, named in the data collection disclosure. Declared in this
# last stage only, so a new commit changes no build layer and no cache entry before it.
ARG OPAA_COMMIT=
ENV OPAA_BUILD_COMMIT=${OPAA_COMMIT}
COPY --from=build /app/backend/build/libs/*.jar app.jar
COPY --from=build /app/probe/HealthProbe.class /app/probe/HealthProbe.class
# The process needs no privilege of its own: it binds 8080 (above 1024) and writes to /app/uploads,
# to /tmp (1777 in the base, java.io.tmpdir) and to whatever temp directory the operator configures.
# Everything else it reads, so the root filesystem may be mounted read-only once /tmp (and
# /app/uploads for the filesystem store) is writable; PDFBox's font cache falls back to
# java.io.tmpdir when the home directory is not writable. Explicit so that a change of the base
# image cannot silently bring uid 0 back.
USER 65532:65532
EXPOSE 8080
# After an OutOfMemoryError no thread pool, lock or half-written state of the process can be
# trusted; the JVM exits and Compose or Kubernetes restarts the container.
ENTRYPOINT ["/opt/java/openjdk/bin/java", "-XX:+ExitOnOutOfMemoryError", "-Duser.language=en", "-Duser.country=US", "-jar", "/app/app.jar"]
