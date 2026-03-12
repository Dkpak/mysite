function toggleNav(open) {
    const sidenav = document.getElementById("mySidenav");
    const mainApp = document.getElementById("main-app");
    
    if (open) {
        sidenav.style.width = "250px";
        mainApp.style.transform = "translateX(250px)";
        if(document.body.classList.contains('t-aurora')) {
            mainApp.style.filter = "blur(5px)";
        }
    } else {
        sidenav.style.width = "0";
        mainApp.style.transform = "translateX(0)";
        mainApp.style.filter = "none";
    }
}

function toggleSettings(show) {
    const modal = document.getElementById('settings-modal');
    if (show) {
        modal.style.display = 'block';
        setTimeout(() => modal.style.opacity = "1", 10);
        toggleNav(false);
    } else {
        modal.style.opacity = "0";
        setTimeout(() => modal.style.display = 'none', 300);
    }
}

window.onclick = function(e) {
    const modal = document.getElementById('settings-modal');
    if (e.target === modal) toggleSettings(false);
}

function setTheme(themeName) {
    document.body.className = '';
    if (themeName !== 'default') {
        document.body.classList.add('t-' + themeName);
    }
    localStorage.setItem('userTheme', themeName);
}

function savePrefix() {
    const val = document.getElementById('default-name-setting').value;
    localStorage.setItem('defaultPrefix', val);
}

document.addEventListener('DOMContentLoaded', () => {
    
    const savedTheme = localStorage.getItem('userTheme');
    if (savedTheme) setTheme(savedTheme);

    const savedPrefix = localStorage.getItem('defaultPrefix');
    if (savedPrefix) {
        document.getElementById('default-name-setting').value = savedPrefix;
        document.getElementById('custom-filename').value = savedPrefix;
    }

    const track = document.getElementById('slider-track');
    const pageIndicator = document.getElementById('page-indicator');
    let currentPage = 1;

    document.getElementById('next-btn').onclick = () => { currentPage = 2; updateSlider(); };
    document.getElementById('prev-btn').onclick = () => { currentPage = 1; updateSlider(); };

    function updateSlider() {
        track.style.transform = currentPage === 1 ? 'translateX(0)' : 'translateX(-50%)';
        pageIndicator.innerText = `Toolbox (${currentPage}/2)`;
        document.getElementById('prev-btn').classList.toggle('disabled', currentPage === 1);
        document.getElementById('next-btn').classList.toggle('disabled', currentPage === 2);
    }

    let activeTool = null;
    let fileQueue = [];
    const workspace = document.getElementById('workspace');
    const statusText = document.getElementById('filename-display');
    const inputField = document.getElementById('user-input');
    const processBtn = document.getElementById('process-btn');
    const dropZone = document.querySelector('.drop-zone');
    const hiddenInput = document.createElement('input'); 
    
    hiddenInput.type = 'file'; hiddenInput.multiple = true; hiddenInput.style.display = 'none';
    document.body.appendChild(hiddenInput);

    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.tool-btn').forEach(b => {
                b.style.transform = ''; b.style.filter = ''; b.style.border = '';
                b.style.boxShadow = '';
            });
            this.style.transform = 'translateY(-5px)';
            
            if(document.body.classList.contains('t-aurora')) {
                this.style.borderColor = '#fff';
                this.style.boxShadow = '0 0 20px rgba(255,255,255,0.4)';
            } else {
                this.style.filter = 'brightness(1.1)';
                this.style.border = '2px solid white';
            }
            
            activeTool = this.getAttribute('data-tool');
            if(document.getElementById('mode-normal')) document.getElementById('mode-normal').checked = true;
            updateUI();
        });
    });

    document.getElementsByName('mode').forEach(rb => {
        rb.addEventListener('change', updateUI);
    });

    function updateUI() {
        if (!activeTool) return;
        if (fileQueue.length > 0) {
            workspace.style.display = 'block';
            workspace.scrollIntoView({behavior:'smooth'});
        }

        document.getElementById('options-panel').style.display = 'none';
        document.getElementById('mode-switch-container').style.display = 'none';
        document.getElementById('format-select-container').style.display = 'none';
        document.getElementById('text-input-container').style.display = 'none';
        inputField.value = "";

        const isReverse = document.getElementById('mode-reverse').checked;
        const panel = document.getElementById('options-panel');
        const help = document.getElementById('input-help');
        const lblNorm = document.querySelector("label[for='mode-normal']");
        const lblRev = document.querySelector("label[for='mode-reverse']");

        if(lblNorm) lblNorm.innerText = "Normal";
        if(lblRev) lblRev.innerText = "Reverse";

        if (activeTool === 'security') {
            panel.style.display = 'block'; 
            document.getElementById('mode-switch-container').style.display = 'block'; 
            document.getElementById('text-input-container').style.display = 'block';
            
            lblNorm.innerText = "Lock";
            lblRev.innerText = "Unlock";

            inputField.placeholder = isReverse ? "Enter Password" : "New Password";
            help.innerText = isReverse ? "Password to open file" : "Password to encrypt file";
        }
        else if (activeTool === 'word_tools') {
            panel.style.display = 'block'; 
            document.getElementById('mode-switch-container').style.display = 'block';
            
            lblNorm.innerText = "PDF to Word";
            lblRev.innerText = "Word to PDF (PC Only)";

            if (document.getElementById('mode-reverse').checked) {
                alert("Word-to-PDF requires a Windows Server environment.");
                document.getElementById('mode-normal').checked = true;
            }
        }
        else if (activeTool === 'img_tools') {
            panel.style.display = 'block'; document.getElementById('mode-switch-container').style.display = 'block';
            
            lblNorm.innerText = "Img to PDF";
            lblRev.innerText = "PDF to Img";

            if (isReverse) document.getElementById('format-select-container').style.display = 'block';
        }
        else if (['extract', 'rearrange'].includes(activeTool)) {
            panel.style.display = 'block'; document.getElementById('text-input-container').style.display = 'block';
            inputField.placeholder = activeTool === 'extract' ? "e.g. 1-3, 5" : "e.g. 2, 1, 3";
            help.innerText = activeTool === 'extract' ? "Pages to keep (e.g. 1-3)" : "New page order";
        }
    }

    processBtn.onclick = () => {
        if (!activeTool) return alert("Please select a tool first.");
        if (fileQueue.length === 0) return alert("Please upload a file.");

        const originalText = processBtn.innerText;
        processBtn.innerText = "Processing...";
        processBtn.disabled = true;
        
        const formData = new FormData();
        formData.append('tool', activeTool);
        formData.append('user_input', inputField.value);
        formData.append('custom_name', document.getElementById('custom-filename').value);
        formData.append('is_reverse', document.getElementById('mode-reverse').checked);
        formData.append('img_format', document.getElementById('format-select').value);
        
        fileQueue.forEach(f => formData.append('files', f));

        fetch('/process', { method: 'POST', body: formData })
        .then(res => {
            if (res.ok) return res.blob();
            throw new Error("Server Error");
        })
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            
            let ext = 'pdf';
            if (activeTool === 'word_tools' && !document.getElementById('mode-reverse').checked) ext = 'docx';
            if (activeTool === 'img_tools' && document.getElementById('mode-reverse').checked) ext = 'zip';
            if (activeTool === 'split') ext = 'zip';
            
            let name = document.getElementById('custom-filename').value || `result.${ext}`;
            if (!name.includes('.')) name += `.${ext}`;
            
            a.download = name;
            a.click();
            
            processBtn.innerText = "Success!";
            setTimeout(() => { 
                processBtn.innerText = originalText; 
                processBtn.disabled = false; 
            }, 3000);
        })
        .catch(err => {
            console.error(err);
            alert("Something went wrong.");
            processBtn.innerText = "Failed";
            processBtn.disabled = false;
        });
    };

    dropZone.onclick = () => { hiddenInput.value = null; hiddenInput.click(); };
    hiddenInput.onchange = (e) => handleFiles(e.target.files);
    dropZone.ondragover = (e) => { e.preventDefault(); };
    dropZone.ondrop = (e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); };

    function handleFiles(files) {
        if (!files.length) return;
        fileQueue = Array.from(files);
        workspace.style.display = 'block';
        statusText.innerText = fileQueue.length === 1 ? fileQueue[0].name : `${fileQueue.length} files selected`;
        setTimeout(() => { workspace.scrollIntoView({ behavior: 'smooth' }); }, 100);
    }
});