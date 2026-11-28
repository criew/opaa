package io.opaa.chat;

import java.util.Map;

/**
 * Domain counterpart of the generated {@code ChunkLocation}: where a chunk sits in its document.
 * Persisted in a turn's sources JSON; property names match the DTO's {@code @JsonProperty} names.
 */
public final class ChatSourceLocation {

  private int chunkIndex;
  private String location;

  /**
   * The cited chunk's anchor as stored on the chunk ({@code ChunkAnchor#toMetadata}), kept as a
   * snapshot of the moment of the answer: a later re-index may renumber the chunks, the anchor
   * still names the passage. Null for a source assembled before anchors existed.
   */
  private Map<String, Object> anchor;

  public ChatSourceLocation() {}

  public ChatSourceLocation(int chunkIndex) {
    this.chunkIndex = chunkIndex;
  }

  public ChatSourceLocation location(String location) {
    this.location = location;
    return this;
  }

  public ChatSourceLocation anchor(Map<String, Object> anchor) {
    this.anchor = anchor;
    return this;
  }

  public int getChunkIndex() {
    return chunkIndex;
  }

  public void setChunkIndex(int chunkIndex) {
    this.chunkIndex = chunkIndex;
  }

  public String getLocation() {
    return location;
  }

  public void setLocation(String location) {
    this.location = location;
  }

  public Map<String, Object> getAnchor() {
    return anchor;
  }

  public void setAnchor(Map<String, Object> anchor) {
    this.anchor = anchor;
  }
}
