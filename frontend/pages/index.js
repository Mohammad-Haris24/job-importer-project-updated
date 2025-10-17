import useSWR from 'swr';
import { useEffect } from 'react';
const fetcher = (url) => fetch(url).then(res => res.json());

export default function Home() {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
  const { data, error, mutate } = useSWR(`${backend}/api/import-logs?limit=50`, fetcher, { refreshInterval: 0 });

  useEffect(() => {
    // Connect to backend socket.io for realtime updates
    const { io } = require("socket.io-client");
    const socket = io(backend, { transports: ['websocket'] });
    socket.on('connect', () => console.log('connected to socket', socket.id));
    socket.on('import-log-updated', (payload) => {
      // payload: { importLogId } -> refresh the list
      mutate();
    });
    socket.on('disconnect', () => console.log('socket disconnected'));
    return () => socket.close();
  }, [backend, mutate]);

  if (error) return <div>Error loading</div>;
  if (!data) return <div>Loading...</div>;

  return (
    <div style={{ fontFamily: 'Inter, Arial, sans-serif', padding: 24 }}>
      <h1>Import History</h1>
      <button onClick={() => mutate()} style={{ marginBottom: 12 }}>Refresh</button>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid #ddd' }}>
            <th>FileName / Feed URL</th>
            <th>Timestamp</th>
            <th>Total</th>
            <th>Imported</th>
            <th>New</th>
            <th>Updated</th>
            <th>Failed</th>
          </tr>
        </thead>
        <tbody>
          {data.data.map(log => (
            <tr key={log._id} style={{ borderBottom: '1px solid #f2f2f2' }}>
              <td style={{ maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis' }}>{log.fileName}</td>
              <td>{new Date(log.timestamp).toLocaleString()}</td>
              <td>{log.totalFetched || 0}</td>
              <td>{(log.totalImported)||0}</td>
              <td>{log.newJobs||0}</td>
              <td>{log.updatedJobs||0}</td>
              <td>{(log.failedJobs && log.failedJobs.length) || 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
