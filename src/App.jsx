import { useState, useRef, useEffect } from 'react';
import { Container, Card, Form, Button, Spinner, Alert, ListGroup, ProgressBar } from 'react-bootstrap';

// --- IMPORTANT: Your Supabase Keys Go Here ---
// Get these from your Supabase Project Settings -> API page
const SUPABASE_URL = 'https://pwbfcjirhtqpszlzlmga.supabase.co/'; 
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB3YmZjamlyaHRxcHN6bHpsbWdhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg0MDM0MDgsImV4cCI6MjA3Mzk3OTQwOH0.z13dbEauo-u577QUx_UiVaUEJGf4aPTV1G1NuG65kt4';

// Libraries are loaded from index.html and are now available on the 'window' object.
const { createClient } = window.supabase;
const CryptoJS = window.CryptoJS;

// Initialize the Supabase client once.
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function App() {
  const [imageFile, setImageFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  
  const modelRef = useRef(null);

  useEffect(() => {
    async function loadModel() {
      // We check if the libraries from index.html are ready
      if (!window.mobilenet || !CryptoJS || !window.supabase) {
        setTimeout(loadModel, 1000); // Check again in 1 second
        return;
      }
      try {
        console.log("Loading AI model...");
        const loadedModel = await window.mobilenet.load();
        modelRef.current = loadedModel;
        console.log("Model loaded successfully!");
        setError(null);
      } catch (err) {
        setError("Could not load the AI model. Please check your internet connection.");
      }
    }
    loadModel();
  }, []);

  // This function calculates the image hash directly in the browser using CryptoJS
  const calculateImageHash = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const binaryStr = event.target.result;
        const hash = CryptoJS.SHA256(CryptoJS.lib.WordArray.create(binaryStr)).toString();
        resolve(hash);
      };
      reader.onerror = (error) => reject(error);
      reader.readAsArrayBuffer(file);
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setResult(null);
      setError(null);
    }
  };
  
  const handleAnalyzeClick = async () => {
    if (!imageFile) {
      setError("Please select an image file first.");
      return;
    }
    if (SUPABASE_URL === 'YOUR_SUPABASE_URL_HERE' || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY_HERE') {
      setError("Supabase is not configured. Please add your URL and Key at the top of App.jsx.");
      return;
    }

    setIsLoading(true);
    setResult(null);
    setError(null);

    try {
      // Step 1: Run the AI analysis in the browser
      const imageElement = document.createElement('img');
      imageElement.src = URL.createObjectURL(imageFile);
      await new Promise(resolve => imageElement.onload = resolve);
      const predictions = await modelRef.current.classify(imageElement);
      
      const realObjectKeywords = ['cat', 'dog', 'bird', 'car', 'person', 'man', 'woman', 'child', 'tree', 'flower', 'building', 'sky', 'animal', 'people', 'food', 'plant', 'vehicle'];
      const topPrediction = predictions[0]?.className.toLowerCase() || '';
      let isFake = !realObjectKeywords.some(keyword => topPrediction.includes(keyword));

      // Step 2: Get the virality count from Supabase (without using a function)
      const hash = await calculateImageHash(imageFile);
      let reportCount = 1;

      // 2.1: First, we try to find an existing record
      const { data: existingImage, error: selectError } = await supabase
        .from('images')
        .select('report_count')
        .eq('image_hash', hash)
        .single(); // .single() returns one object or null

      if (selectError && selectError.code !== 'PGRST116') { // Ignore 'PGRST116' which means "not found"
        throw new Error(`Supabase select error: ${selectError.message}`);
      }
      
      if (existingImage) {
        // 2.2: If it exists, we update the count
        reportCount = existingImage.report_count + 1;
        const { error: updateError } = await supabase
          .from('images')
          .update({ report_count: reportCount })
          .eq('image_hash', hash);
        if (updateError) throw new Error(`Supabase update error: ${updateError.message}`);
      } else {
        // 2.3: If it doesn't exist, we create a new record
        const { error: insertError } = await supabase
          .from('images')
          .insert({ image_hash: hash, report_count: 1 });
        if (insertError) throw new Error(`Supabase insert error: ${insertError.message}`);
      }
      
      setResult({
        predictions: predictions,
        isFake: isFake,
        topPrediction: topPrediction,
        reportCount: reportCount
      });

    } catch (err) {
      console.error("Analysis failed:", err);
      setError("An error occurred during analysis. Please check your Supabase keys and table permissions.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Container>
      <Card>
        <Card.Header as="h3">
          Verif-AI: Community Watch
        </Card.Header>
        <Card.Body>
          <Card.Title>Is Your Image Real or AI-Generated?</Card.Title>
          <Card.Text>
            Upload an image to check its authenticity and see if it's spreading in the community.
          </Card.Text>
          
          <Form.Group controlId="formFile" className="mb-3">
            <Form.Label>Upload an image to check:</Form.Label>
            <Form.Control type="file" accept="image/png, image/jpeg" onChange={handleFileChange} />
          </Form.Group>
          
          <div className="d-grid">
            <Button 
              variant="primary" 
              size="lg" 
              onClick={handleAnalyzeClick} 
              disabled={isLoading || !modelRef.current}
            >
              {isLoading && <Spinner as="span" animation="border" size="sm" role="status" aria-hidden="true" />}
              {isLoading ? ' Analyzing...' : (modelRef.current ? 'Analyze Image' : 'Loading AI Model...')}
            </Button>
          </div>

          {error && <Alert variant={modelRef.current ? 'danger' : 'info'} className="mt-3">{error}</Alert>}

          {result && (
            <div className="mt-4">
              <h4>Analysis Result</h4>
              {/* THE "WOW" FACTOR: The Community Alert */}
              {result.reportCount > 1 && (
                <Alert variant='info'>
                  <Alert.Heading>Community Alert 🔥</Alert.Heading>
                  This same image has already been checked <strong>{result.reportCount} times</strong> by other users.
                </Alert>
              )}

              <Alert variant={result.isFake ? 'danger' : 'success'}>
                <Alert.Heading>
                  {result.isFake ? '🔴 Suspicious Image Detected' : '✅ Looks Like a Real Photograph'}
                </Alert.Heading>
                <p>The AI's top guess for this image is: <strong>{result.topPrediction}</strong>.</p>
              </Alert>
               <ListGroup>
                <ListGroup.Item><strong>Top 3 AI Guesses:</strong></ListGroup.Item>
                {result.predictions.slice(0, 3).map((p, index) => (
                   <ListGroup.Item key={index} className="d-flex justify-content-between align-items-center">
                     {p.className}
                     <ProgressBar 
                       now={p.probability * 100} 
                       label={`${(p.probability * 100).toFixed(1)}%`} 
                       style={{width: '30%'}} 
                       variant="info" 
                     />
                   </ListGroup.Item>
                ))}
              </ListGroup>
            </div>
          )}
        </Card.Body>
        <Card.Footer className="text-muted text-center">
          A tool to promote digital literacy and fight misinformation.
        </Card.Footer>
      </Card>
    </Container>
  );
}

export default App;

