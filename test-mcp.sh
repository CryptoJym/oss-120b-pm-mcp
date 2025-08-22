#!/bin/bash
# Test the OSS 120B PM MCP Server

echo "Testing OSS 120B PM MCP Server..."
cd "$(dirname "$0")"

# Start the server and capture the output
timeout 5s npm run dev 2>&1 | grep -E "(Starting|running|loaded)" && echo "✓ Server starts successfully" || echo "✗ Server failed to start"

# Check if Ollama is accessible
curl -s http://localhost:11434/api/tags > /dev/null 2>&1 && echo "✓ Ollama is accessible" || echo "✗ Ollama is not accessible"

# Check if the model is available
ollama list 2>/dev/null | grep -q "gpt-oss:120b" && echo "✓ OSS 120B model is available" || echo "✗ OSS 120B model not found"

echo "Test complete!"
