package io.opaa.knowledge;

import io.opaa.instance.CurrentInstance;
import io.opaa.instance.InstanceRegistry;
import io.opaa.observability.SeparateHealthGroup;
import java.time.Clock;
import java.util.Set;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.health.actuate.endpoint.HealthEndpointGroupsPostProcessor;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Selects the {@link UploadedOriginalStore} adapter from {@code opaa.upload.store} (ADR-0030,
 * Entscheidung 1): {@code filesystem} or {@code s3}. Any other value or an incomplete {@code s3}
 * refuses the start; an unreachable store does not (Entscheidung 9) and shows in the {@code
 * upload-store} health group.
 */
@Configuration
@EnableConfigurationProperties({UploadS3Properties.class, LibraryProperties.class})
public class UploadStorageConfiguration {

  public static final String HEALTH_CONTRIBUTOR = "uploadStore";
  public static final String HEALTH_GROUP = "upload-store";

  @Bean
  UploadedOriginalStore uploadedOriginalStore(
      UploadProperties uploadProperties,
      UploadS3Properties s3Properties,
      CurrentInstance currentInstance,
      InstanceRegistry instanceRegistry,
      Clock clock) {
    String store = uploadProperties.store();
    if (FilesystemUploadedOriginalStore.STORE_NAME.equalsIgnoreCase(store)) {
      return new FilesystemUploadedOriginalStore(uploadProperties);
    }
    if (S3UploadedOriginalStore.STORE_NAME.equalsIgnoreCase(store)) {
      s3Properties.requireComplete();
      return new S3UploadedOriginalStore(
          s3Properties,
          new WorkingDirectoryOwner(currentInstance::id, instanceRegistry::isAlive),
          clock);
    }
    throw new IllegalStateException(
        ("Unknown storage backend \"%s\" configured for opaa.upload.store. "
                + "Available are \"%s\" and \"%s\". See docs/handbuch/betrieb/originalablage.md.")
            .formatted(
                store,
                FilesystemUploadedOriginalStore.STORE_NAME,
                S3UploadedOriginalStore.STORE_NAME));
  }

  /** The contributor {@code uploadStore}, only where there is a remote store to probe. */
  @Bean
  @ConditionalOnProperty(
      name = "opaa.upload.store",
      havingValue = S3UploadedOriginalStore.STORE_NAME)
  HealthIndicator uploadStoreHealthIndicator(UploadedOriginalStore uploadedOriginalStore) {
    if (!(uploadedOriginalStore instanceof S3UploadedOriginalStore s3Store)) {
      throw new IllegalStateException(
          "opaa.upload.store=s3 selected, but the store is " + uploadedOriginalStore.getClass());
    }
    return new UploadStoreHealthIndicator(s3Store);
  }

  @Bean
  @ConditionalOnProperty(
      name = "opaa.upload.store",
      havingValue = S3UploadedOriginalStore.STORE_NAME)
  HealthEndpointGroupsPostProcessor uploadStoreHealthGroup() {
    return new SeparateHealthGroup(HEALTH_GROUP, Set.of(HEALTH_CONTRIBUTOR));
  }
}
