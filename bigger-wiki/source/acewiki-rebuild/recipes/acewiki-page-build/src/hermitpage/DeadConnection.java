// block: AceWiki in the page
// Stand-in connection that NoWait hands back when HermiT opens a URL in the page build.
// Every attempt to use it fails with a plain no-network error.
package hermitpage;
/** A connection that never opens: the page build has no network. */
public final class DeadConnection extends java.net.HttpURLConnection {
  // makes a dead connection for the given URL
  public DeadConnection(java.net.URL u) { super(u); }
  // fails, since the page has no network
  public void connect() throws java.io.IOException { throw new java.io.IOException("no network in the page"); }
  // does nothing, since nothing was opened
  public void disconnect() {}
  // says no proxy is used
  public boolean usingProxy() { return false; }
  public java.io.InputStream getInputStream() throws java.io.IOException { throw new java.io.IOException("no network in the page"); }
  public java.io.OutputStream getOutputStream() throws java.io.IOException { throw new java.io.IOException("no network in the page"); }
  // fails, since there is no response without a network
  public int getResponseCode() throws java.io.IOException { throw new java.io.IOException("no network in the page"); }
  // gives no header, since nothing was fetched
  public String getHeaderField(String n) { return null; }
}
